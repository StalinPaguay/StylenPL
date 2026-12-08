from datetime import datetime, timezone

from bson import ObjectId
from pymongo import ASCENDING, DESCENDING, ReturnDocument

from backend.app.database.mongodb import database


class OrderRepository:
    """Persistence layer for commercial orders."""

    MAX_PAGE_SIZE = 50

    VALID_STATUSES = frozenset({
        "pendiente",
        "confirmado",
        "preparando",
        "enviado",
        "entregado",
        "cancelado",
    })

    VALID_TRANSITIONS = {
        "pendiente": frozenset({
            "confirmado",
            "cancelado",
        }),
        "confirmado": frozenset({
            "preparando",
        }),
        "preparando": frozenset({
            "enviado",
        }),
        "enviado": frozenset({
            "entregado",
        }),
        "entregado": frozenset(),
        "cancelado": frozenset(),
    }

    def __init__(self):
        self.collection = database["orders"]

    @staticmethod
    def validate_id(value):
        if (
            not isinstance(value, str)
            or not ObjectId.is_valid(value)
        ):
            raise ValueError(
                "Identificador invalido."
            )

        return str(ObjectId(value))

    @staticmethod
    def require_transaction(session):
        if (
            session is None
            or not session.in_transaction
        ):
            raise ValueError(
                "La operacion requiere "
                "una transaccion activa."
            )

    async def ensure_indexes(self):
        await self.collection.create_index(
            [
                ("checkout_id", ASCENDING),
                ("seller_id", ASCENDING),
            ],
            unique=True,
            name="unique_checkout_seller",
        )

        await self.collection.create_index(
            [
                ("buyer_id", ASCENDING),
                ("created_at", DESCENDING),
                ("_id", DESCENDING),
            ],
            name="orders_buyer_history",
        )

        await self.collection.create_index(
            [
                ("seller_id", ASCENDING),
                ("created_at", DESCENDING),
                ("_id", DESCENDING),
            ],
            name="orders_seller_history",
        )

        await self.collection.create_index(
            [
                ("status", ASCENDING),
                ("created_at", DESCENDING),
            ],
            name="orders_status_created",
        )

        await self.collection.create_index(
            [
                ("items.publication_id", ASCENDING),
            ],
            unique=True,
            name="unique_order_publication",
        )

    async def create(self, document, session):
        self.require_transaction(session)

        payload = dict(document)

        for field in [
            "checkout_id",
            "buyer_id",
            "seller_id",
        ]:
            payload[field] = self.validate_id(
                payload[field]
            )

        if (
            payload["buyer_id"]
            == payload["seller_id"]
        ):
            raise ValueError(
                "Comprador y vendedor "
                "deben ser distintos."
            )

        if "_id" in payload:
            payload["_id"] = ObjectId(
                self.validate_id(
                    str(payload["_id"])
                )
            )
        else:
            payload["_id"] = ObjectId()

        result = await self.collection.insert_one(
            payload,
            session=session,
        )

        payload["_id"] = result.inserted_id

        return payload

    async def find_by_id(
        self,
        order_id,
        session=None,
    ):
        order_id = self.validate_id(order_id)

        return await self.collection.find_one(
            {"_id": ObjectId(order_id)},
            session=session,
        )

    async def find_by_participant(
        self,
        order_id,
        user_id,
        session=None,
    ):
        order_id = self.validate_id(order_id)
        user_id = self.validate_id(user_id)

        return await self.collection.find_one(
            {
                "_id": ObjectId(order_id),
                "$or": [
                    {"buyer_id": user_id},
                    {"seller_id": user_id},
                ],
            },
            session=session,
        )

    async def find_by_checkout(
        self,
        checkout_id,
        buyer_id,
        session=None,
    ):
        checkout_id = self.validate_id(
            checkout_id
        )

        buyer_id = self.validate_id(buyer_id)

        cursor = self.collection.find(
            {
                "checkout_id": checkout_id,
                "buyer_id": buyer_id,
            },
            session=session,
        ).sort([
            ("created_at", ASCENDING),
            ("_id", ASCENDING),
        ])

        return await cursor.to_list(length=50)

    async def _find_history(
        self,
        field,
        user_id,
        page=1,
        page_size=20,
        status=None,
    ):
        if field not in {
            "buyer_id",
            "seller_id",
        }:
            raise ValueError(
                "Tipo de historial invalido."
            )

        user_id = self.validate_id(user_id)

        if (
            type(page) is not int
            or page < 1
            or page > 10000
        ):
            raise ValueError(
                "Pagina invalida."
            )

        if (
            type(page_size) is not int
            or page_size < 1
            or page_size > self.MAX_PAGE_SIZE
        ):
            raise ValueError(
                "Tamano de pagina invalido."
            )

        query = {
            field: user_id,
        }

        if status is not None:
            if status not in self.VALID_STATUSES:
                raise ValueError(
                    "Estado de pedido invalido."
                )

            query["status"] = status

        total = await (
            self.collection.count_documents(
                query
            )
        )

        cursor = (
            self.collection.find(query)
            .sort([
                ("created_at", DESCENDING),
                ("_id", DESCENDING),
            ])
            .skip((page - 1) * page_size)
            .limit(page_size)
        )

        items = await cursor.to_list(
            length=page_size
        )

        return items, total

    async def find_purchases(
        self,
        buyer_id,
        page=1,
        page_size=20,
        status=None,
    ):
        return await self._find_history(
            "buyer_id",
            buyer_id,
            page,
            page_size,
            status,
        )

    async def find_sales(
        self,
        seller_id,
        page=1,
        page_size=20,
        status=None,
    ):
        return await self._find_history(
            "seller_id",
            seller_id,
            page,
            page_size,
            status,
        )

    async def update_status_if_current(
        self,
        order_id,
        seller_id,
        expected_status,
        new_status,
        session,
    ):
        self.require_transaction(session)

        order_id = self.validate_id(order_id)
        seller_id = self.validate_id(seller_id)

        allowed = self.VALID_TRANSITIONS.get(
            expected_status,
            frozenset(),
        )

        if new_status not in allowed:
            raise ValueError(
                "Transicion de estado no permitida."
            )

        if new_status in {
            "confirmado",
            "cancelado",
            "entregado",
        }:
            raise ValueError(
                "El cambio requiere "
                "el servicio comercial correspondiente."
            )

        return await self.collection.find_one_and_update(
            {
                "_id": ObjectId(order_id),
                "seller_id": seller_id,
                "status": expected_status,
                "payment_status": "confirmado",
            },
            {
                "$set": {
                    "status": new_status,
                    "updated_at": datetime.now(
                        timezone.utc
                    ),
                },
                "$inc": {
                    "version": 1,
                },
            },
            return_document=ReturnDocument.AFTER,
            session=session,
        )


    async def confirm_delivery(
        self,
        order_id,
        buyer_id,
        session,
    ):
        self.require_transaction(session)

        order_id = self.validate_id(order_id)
        buyer_id = self.validate_id(buyer_id)

        return await self.collection.find_one_and_update(
            {
                "_id": ObjectId(order_id),
                "buyer_id": buyer_id,
                "status": "enviado",
                "payment_status": "confirmado",
            },
            {
                "$set": {
                    "status": "entregado",
                    "updated_at": datetime.now(
                        timezone.utc
                    ),
                },
                "$inc": {
                    "version": 1,
                },
            },
            return_document=ReturnDocument.AFTER,
            session=session,
        )
