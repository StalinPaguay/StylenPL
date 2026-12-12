import inspect
from math import ceil

from pymongo.errors import OperationFailure

from backend.app.repositories.order_repository import (
    OrderRepository,
)
from backend.app.repositories.payment_repository import (
    PaymentRepository,
)
from backend.app.schemas.commerce import (
    OrderResponse,
    OrderHistoryResponse,
    PaymentResponse,
)

from backend.app.services.notification_service import NotificationService


class OrderService:
    """Manage purchases, sales and simulated receipts."""

    SELLER_TRANSITIONS = {
        "confirmado": "preparando",
        "preparando": "enviado",
    }

    def __init__(
        self,
        order_repository=None,
        payment_repository=None,
    ):
        self.order_repository = (
            order_repository
            or OrderRepository()
        )

        self.payment_repository = (
            payment_repository
            or PaymentRepository()
        )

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

    def serialize_history(
        self,
        documents,
        total,
        page,
        page_size,
    ):
        total_pages = ceil(
            total / page_size
        )

        return OrderHistoryResponse(
            items=[
                self.serialize_order(document)
                for document in documents
            ],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
            has_next=page < total_pages,
            has_previous=page > 1,
        )

    async def list_purchases(
        self,
        buyer_id,
        page=1,
        page_size=20,
        status=None,
    ):
        documents, total = (
            await self.order_repository.find_purchases(
                buyer_id,
                page=page,
                page_size=page_size,
                status=status,
            )
        )

        return self.serialize_history(
            documents,
            total,
            page,
            page_size,
        )

    async def list_sales(
        self,
        seller_id,
        page=1,
        page_size=20,
        status=None,
    ):
        documents, total = (
            await self.order_repository.find_sales(
                seller_id,
                page=page,
                page_size=page_size,
                status=status,
            )
        )

        return self.serialize_history(
            documents,
            total,
            page,
            page_size,
        )

    async def get_order(
        self,
        user_id,
        order_id,
    ):
        document = await (
            self.order_repository.find_by_participant(
                order_id,
                user_id,
            )
        )

        if document is None:
            return None

        return self.serialize_order(document)

    async def get_receipt(
        self,
        user_id,
        order_id,
    ):
        order = await (
            self.order_repository.find_by_participant(
                order_id,
                user_id,
            )
        )

        if order is None:
            return None

        payment = await (
            self.payment_repository.find_by_order(
                order_id,
            )
        )

        if payment is None:
            raise RuntimeError(
                "No existe el pago asociado."
            )

        if (
            payment["buyer_id"] != order["buyer_id"]
            or payment["checkout_id"] != order["checkout_id"]
            or payment["amount_cents"] != order["total_cents"]
            or payment["status"] != order["payment_status"]
            or payment.get("simulated") is not True
        ):
            raise RuntimeError(
                "Integridad comercial inconsistente."
            )

        return self.serialize_payment(payment)

    async def apply_status_change(
        self,
        user_id,
        order_id,
        new_status,
        session,
    ):
        order = await (
            self.order_repository.find_by_participant(
                order_id,
                user_id,
                session=session,
            )
        )

        if order is None:
            return None

        current_status = order["status"]

        if order["payment_status"] != "confirmado":
            raise ValueError(
                "El pago no esta confirmado."
            )

        if new_status == "entregado":
            if order["buyer_id"] != user_id:
                raise PermissionError(
                    "Solo el comprador puede "
                    "confirmar la recepcion."
                )

            if current_status == "entregado":
                return self.serialize_order(order)

            if current_status != "enviado":
                raise ValueError(
                    "El pedido debe estar enviado."
                )

            updated = await (
                self.order_repository.confirm_delivery(
                    order_id,
                    user_id,
                    session=session,
                )
            )

        elif new_status in {
            "preparando",
            "enviado",
        }:
            if order["seller_id"] != user_id:
                raise PermissionError(
                    "Solo el vendedor puede "
                    "gestionar la preparacion y el envio."
                )

            if current_status == new_status:
                return self.serialize_order(order)

            expected_next = (
                self.SELLER_TRANSITIONS.get(
                    current_status
                )
            )

            if expected_next != new_status:
                raise ValueError(
                    "Transicion de pedido no permitida."
                )

            updated = await (
                self.order_repository
                .update_status_if_current(
                    order_id,
                    user_id,
                    current_status,
                    new_status,
                    session=session,
                )
            )

        else:
            raise ValueError(
                "Estado comercial no permitido."
            )

        if updated is None:
            raise ValueError(
                "El pedido cambio durante la operacion. "
                "Actualiza la informacion."
            )

        event_types = {
            "preparando": "order_preparing",
            "enviado": "order_shipped",
            "entregado": "order_delivered",
        }

        recipient_id = (
            order["seller_id"]
            if new_status == "entregado"
            else order["buyer_id"]
        )

        await NotificationService().emit(
            user_id=recipient_id,
            notification_type=event_types[new_status],
            resource_id=order_id,
            session=session,
        )

        return self.serialize_order(updated)

    async def update_status(
        self,
        user_id,
        order_id,
        new_status,
    ):
        user_id = (
            self.order_repository.validate_id(
                user_id
            )
        )

        order_id = (
            self.order_repository.validate_id(
                order_id
            )
        )

        client = (
            self.order_repository.collection
            .database.client
        )

        try:
            session_context = client.start_session()

            if inspect.isawaitable(session_context):
                session_context = await session_context

            async with session_context as session:
                transaction = session.start_transaction()

                if inspect.isawaitable(transaction):
                    transaction = await transaction

                async with transaction:
                    result = await self.apply_status_change(
                        user_id,
                        order_id,
                        new_status,
                        session,
                    )

                return result

        except OperationFailure as error:
            if (
                error.code == 112
                or error.has_error_label(
                    "TransientTransactionError"
                )
                or error.has_error_label(
                    "UnknownTransactionCommitResult"
                )
            ):
                raise ValueError(
                    "No se pudo confirmar el cambio. "
                    "Consulta el pedido e intenta nuevamente."
                ) from error

            raise
