from datetime import datetime, timezone
from hashlib import sha256
import inspect
import json

from bson import ObjectId
from pymongo.errors import (
    DuplicateKeyError,
    OperationFailure,
)

from backend.app.repositories.cart_repository import (
    CartRepository,
)
from backend.app.repositories.order_repository import (
    OrderRepository,
)
from backend.app.repositories.payment_repository import (
    PaymentRepository,
)
from backend.app.repositories.checkout_repository import (
    CheckoutRepository,
)
from backend.app.repositories.exchange_repository import (
    ExchangeRepository,
)
from backend.app.repositories.exchange_request_repository import (
    ExchangeRequestRepository,
)
from backend.app.services.cart_service import CartService
from backend.app.schemas.commerce import (
    CheckoutCreate,
    CheckoutResponse,
    OrderResponse,
    PaymentResponse,
)


from backend.app.repositories.checkout_resolution_repository import (
    CheckoutResolutionRepository,
)
from pymongo.write_concern import WriteConcern

from backend.app.services.notification_service import NotificationService

class CheckoutService:
    """Coordinate atomic simulated purchases."""

    def __init__(
        self,
        checkout_repository=None,
        order_repository=None,
        payment_repository=None,
        cart_repository=None,
        exchange_repository=None,
        request_repository=None,
        cart_service=None,
    ):
        self.checkout_repository = (
            checkout_repository
            or CheckoutRepository()
        )

        self.order_repository = (
            order_repository
            or OrderRepository()
        )

        self.payment_repository = (
            payment_repository
            or PaymentRepository()
        )

        self.cart_repository = (
            cart_repository
            or CartRepository()
        )

        self.exchange_repository = (
            exchange_repository
            or ExchangeRepository()
        )

        self.request_repository = (
            request_repository
            or ExchangeRequestRepository()
        )

        self.cart_service = (
            cart_service
            or CartService()
        )

        self.resolution_repository = (
            CheckoutResolutionRepository()
        )

    @staticmethod
    def build_fingerprint(data):
        payload = {
            "payment_method": data.payment_method,
            "expected_total_cents": (
                data.expected_total_cents
            ),
            "items": sorted(
                [
                    {
                        "publication_id": (
                            item.publication_id.lower()
                        ),
                        "expected_price_cents": (
                            item.expected_price_cents
                        ),
                    }
                    for item in data.items
                ],
                key=lambda item: item["publication_id"],
            ),
        }

        encoded = json.dumps(
            payload,
            sort_keys=True,
            separators=(",", ":"),
        ).encode("utf-8")

        return sha256(encoded).hexdigest()

    @staticmethod
    def serialize_order(document):
        payload = dict(document)

        payload["id"] = str(
            payload.pop("_id")
        )

        return OrderResponse.model_validate(
            payload
        )

    @staticmethod
    def serialize_payment(document):
        payload = dict(document)

        payload["id"] = str(
            payload.pop("_id")
        )

        return PaymentResponse.model_validate(
            payload
        )

    async def serialize_checkout(
        self,
        document,
        session=None,
    ):
        checkout_id = str(document["_id"])
        buyer_id = document["buyer_id"]

        orders = await (
            self.order_repository.find_by_checkout(
                checkout_id,
                buyer_id,
                session=session,
            )
        )

        payments = await (
            self.payment_repository.find_by_checkout(
                checkout_id,
                buyer_id,
                session=session,
            )
        )

        if {
            str(order["_id"])
            for order in orders
        } != set(document["order_ids"]):
            raise RuntimeError(
                "Integridad de pedidos inconsistente."
            )

        publications = [
            item["publication_id"]
            for order in orders
            for item in order["items"]
        ]

        if (
            len(publications)
            != document["item_count"]
            or set(publications)
            != set(document["publication_ids"])
        ):
            raise RuntimeError(
                "Integridad de prendas inconsistente."
            )

        return CheckoutResponse(
            id=checkout_id,
            buyer_id=buyer_id,
            orders=[
                self.serialize_order(order)
                for order in orders
            ],
            payments=[
                self.serialize_payment(payment)
                for payment in payments
            ],
            total_cents=document["total_cents"],
            currency="USD",
            simulated=True,
            created_at=document["created_at"],
        )

    async def acquire_cart_guard(
        self,
        buyer_id,
        session,
    ):
        self.cart_repository.collection

        await (
            self.cart_repository.collection
            .database["cart_guards"]
            .update_one(
                {"_id": buyer_id},
                {"$inc": {"version": 1}},
                upsert=True,
                session=session,
            )
        )

    async def resolve_existing_checkout(
        self,
        buyer_id,
        data,
        fingerprint,
        session=None,
    ):
        existing = await (
            self.checkout_repository
            .find_by_idempotency_key(
                buyer_id,
                data.idempotency_key,
                session=session,
            )
        )

        if existing is None:
            return None

        if (
            existing["request_fingerprint"]
            != fingerprint
        ):
            raise ValueError(
                "La clave de compra ya fue "
                "utilizada con otros datos."
            )

        return await self.serialize_checkout(
            existing,
            session=session,
        )

    async def validate_cart_items(
        self,
        buyer_id,
        data,
        session,
    ):
        cart_items = await (
            self.cart_repository.find_by_user(
                buyer_id,
                session=session,
            )
        )

        cart_ids = {
            str(item["publication_id"]).lower()
            for item in cart_items
        }

        requested_ids = {
            item.publication_id.lower()
            for item in data.items
        }

        if not requested_ids.issubset(cart_ids):
            raise ValueError(
                "El carrito fue modificado. "
                "Actualiza las prendas seleccionadas."
            )

        groups = {}
        total = 0

        for requested in sorted(
            data.items,
            key=lambda item: (
                item.publication_id.lower()
            ),
        ):
            publication_id = (
                requested.publication_id.lower()
            )

            publication, clothing, available = (
                await self.cart_service.resolve_publication(
                    publication_id,
                    buyer_id,
                    session=session,
                )
            )

            if (
                not available
                or publication is None
                or clothing is None
            ):
                raise ValueError(
                    "Una prenda ya no esta disponible."
                )

            price = publication.get("price_cents")

            if (
                type(price) is not int
                or price < 1
                or price > 1000000
                or price
                != requested.expected_price_cents
            ):
                raise ValueError(
                    "El precio de una prenda cambio. "
                    "Actualiza el carrito."
                )

            seller_id = (
                self.cart_repository.validate_id(
                    str(publication["owner_id"])
                )
            )

            clothing_id = (
                self.cart_repository.validate_id(
                    str(publication["clothing_id"])
                )
            )

            if seller_id == buyer_id:
                raise ValueError(
                    "No puedes comprar tus propias prendas."
                )

            item = {
                "publication_id": publication_id,
                "clothing_id": clothing_id,
                "seller_id": seller_id,
                "title": publication["title"],
                "price_cents": price,
            }

            groups.setdefault(
                seller_id,
                [],
            ).append(item)

            total += price

        if total != data.expected_total_cents:
            raise ValueError(
                "El total de compra cambio."
            )

        return groups, total

    async def create_seller_order(
        self,
        checkout_id,
        buyer_id,
        seller_id,
        items,
        payment_method,
        session,
    ):
        order_id = str(ObjectId())

        subtotal = sum(
            item["price_cents"]
            for item in items
        )

        now = datetime.now(timezone.utc)

        for item in items:
            sold = await (
                self.exchange_repository.sell_if_available(
                    item["publication_id"],
                    buyer_id,
                    order_id,
                    item["price_cents"],
                    session=session,
                )
            )

            if sold is None or sold is False:
                raise ValueError(
                    "Una prenda cambio de disponibilidad."
                )

            await (
                self.request_repository
                .reject_pending_by_exchange(
                    item["publication_id"],
                    session=session,
                )
            )

        order = await self.order_repository.create(
            {
                "_id": ObjectId(order_id),
                "checkout_id": checkout_id,
                "buyer_id": buyer_id,
                "seller_id": seller_id,
                "items": items,
                "subtotal_cents": subtotal,
                "shipping_cents": 0,
                "total_cents": subtotal,
                "currency": "USD",
                "status": "confirmado",
                "payment_status": "confirmado",
                "created_at": now,
                "updated_at": now,
                "version": 0,
            },
            session=session,
        )

        payment = await self.payment_repository.create(
            order_id=order_id,
            checkout_id=checkout_id,
            buyer_id=buyer_id,
            method=payment_method,
            amount_cents=subtotal,
            status="confirmado",
            session=session,
        )

        self.serialize_order(order)
        self.serialize_payment(payment)

        return order_id

    async def execute_purchase(
        self,
        buyer_id,
        data,
        fingerprint,
        session,
    ):
        await self.acquire_cart_guard(
            buyer_id,
            session,
        )

        await self.ensure_checkout_not_cancelled(
            buyer_id,
            data.idempotency_key,
            session=session,
        )

        existing = await (
            self.resolve_existing_checkout(
                buyer_id,
                data,
                fingerprint,
                session=session,
            )
        )

        if existing is not None:
            return existing

        groups, total = (
            await self.validate_cart_items(
                buyer_id,
                data,
                session,
            )
        )

        checkout_id = str(ObjectId())
        order_ids = []

        for seller_id in sorted(groups):
            order_id = await (
                self.create_seller_order(
                    checkout_id,
                    buyer_id,
                    seller_id,
                    groups[seller_id],
                    data.payment_method,
                    session,
                )
            )

            order_ids.append(order_id)

            await NotificationService().emit(
                user_id=seller_id,
                notification_type="sale_confirmed",
                resource_id=str(order_id),
                session=session,
            )

        publication_ids = [
            item.publication_id.lower()
            for item in data.items
        ]

        document = await (
            self.checkout_repository.create(
                checkout_id=checkout_id,
                buyer_id=buyer_id,
                idempotency_key=data.idempotency_key,
                request_fingerprint=fingerprint,
                payment_method=data.payment_method,
                publication_ids=publication_ids,
                order_ids=order_ids,
                total_cents=total,
                session=session,
            )
        )

        removed = await (
            self.cart_repository.remove_selected(
                buyer_id,
                publication_ids,
                session=session,
            )
        )

        if removed != len(publication_ids):
            raise ValueError(
                "El carrito cambio durante la compra."
            )

        await NotificationService().emit(
            user_id=buyer_id,
            notification_type="purchase_confirmed",
            resource_id=checkout_id,
            session=session,
        )

        return await self.serialize_checkout(
            document,
            session=session,
        )

    async def checkout(
        self,
        buyer_id: str,
        data: CheckoutCreate,
    ):
        buyer_id = (
            self.cart_repository.validate_id(
                buyer_id
            )
        )

        fingerprint = self.build_fingerprint(data)

        existing = await (
            self.resolve_existing_checkout(
                buyer_id,
                data,
                fingerprint,
            )
        )

        if existing is not None:
            return existing

        client = (
            self.checkout_repository.collection
            .database.client
        )

        try:
            session_context = client.start_session()

            if inspect.isawaitable(session_context):
                session_context = await session_context

            async with session_context as session:
                transaction = session.start_transaction(write_concern=WriteConcern("majority"))

                if inspect.isawaitable(transaction):
                    transaction = await transaction

                async with transaction:
                    result = await self.execute_purchase(
                        buyer_id,
                        data,
                        fingerprint,
                        session,
                    )

                return result

        except (
            DuplicateKeyError,
            OperationFailure,
        ) as error:
            recoverable = (
                error.code in (11000, 112)
                or error.has_error_label(
                    "TransientTransactionError"
                )
                or error.has_error_label(
                    "UnknownTransactionCommitResult"
                )
            )

            if not recoverable:
                raise

            existing = await (
                self.resolve_existing_checkout(
                    buyer_id,
                    data,
                    fingerprint,
                )
            )

            if existing is not None:
                return existing

            raise ValueError(
                "No se pudo confirmar la compra. "
                "Reintenta con la misma clave."
            ) from error

    async def get_checkout(
        self,
        buyer_id,
        checkout_id,
    ):
        document = await (
            self.checkout_repository.find_by_buyer_and_id(
                buyer_id,
                checkout_id,
            )
        )

        if document is None:
            return None

        return await self.serialize_checkout(
            document
        )

    async def ensure_checkout_not_cancelled(
        self,
        buyer_id,
        idempotency_key,
        session,
    ):
        """Reject cancelled keys inside the buyer transaction."""

        if (
            session is None
            or not session.in_transaction
        ):
            raise RuntimeError(
                "La verificacion requiere una transaccion activa."
            )

        cancelled = await (
            self.resolution_repository.is_cancelled(
                buyer_id,
                idempotency_key,
                session=session,
            )
        )

        if cancelled:
            raise ValueError(
                "La operacion de compra fue anulada."
            )

