from datetime import datetime, timezone
import re

from bson import ObjectId
from pymongo import ASCENDING, DESCENDING

from backend.app.database.mongodb import database


class CheckoutRepository:
    """Persistence layer for checkout operations."""

    MAX_ITEMS = 50
    MAX_TOTAL_CENTS = 50000000

    KEY_PATTERN = re.compile(
        r"^[a-zA-Z0-9_-]{16,100}$"
    )

    FINGERPRINT_PATTERN = re.compile(
        r"^[a-f0-9]{64}$"
    )

    VALID_METHODS = frozenset({
        "tarjeta_simulada",
        "transferencia_simulada",
        "efectivo_simulado",
    })

    def __init__(self):
        self.collection = database["checkouts"]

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

    @classmethod
    def validate_key(cls, value):
        if (
            not isinstance(value, str)
            or not cls.KEY_PATTERN.fullmatch(value)
        ):
            raise ValueError(
                "Clave de idempotencia invalida."
            )

        return value

    @classmethod
    def validate_fingerprint(cls, value):
        if (
            not isinstance(value, str)
            or not cls.FINGERPRINT_PATTERN.fullmatch(
                value
            )
        ):
            raise ValueError(
                "Huella de compra invalida."
            )

        return value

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
                ("buyer_id", ASCENDING),
                ("idempotency_key", ASCENDING),
            ],
            unique=True,
            name="unique_buyer_checkout_key",
        )

        await self.collection.create_index(
            [
                ("buyer_id", ASCENDING),
                ("created_at", DESCENDING),
                ("_id", DESCENDING),
            ],
            name="checkouts_buyer_history",
        )

        await self.collection.create_index(
            [
                ("created_at", DESCENDING),
                ("_id", DESCENDING),
            ],
            name="checkouts_created_at",
        )

    async def create(
        self,
        checkout_id,
        buyer_id,
        idempotency_key,
        request_fingerprint,
        payment_method,
        publication_ids,
        order_ids,
        total_cents,
        session,
    ):
        self.require_transaction(session)

        checkout_id = self.validate_id(
            checkout_id
        )

        buyer_id = self.validate_id(
            buyer_id
        )

        idempotency_key = self.validate_key(
            idempotency_key
        )

        request_fingerprint = (
            self.validate_fingerprint(
                request_fingerprint
            )
        )

        if payment_method not in self.VALID_METHODS:
            raise ValueError(
                "Metodo de pago invalido."
            )

        if (
            type(total_cents) is not int
            or total_cents < 1
            or total_cents > self.MAX_TOTAL_CENTS
        ):
            raise ValueError(
                "Total de compra invalido."
            )

        if not isinstance(
            publication_ids,
            (list, tuple),
        ):
            raise ValueError(
                "Lista de prendas invalida."
            )

        publications = [
            self.validate_id(value)
            for value in publication_ids
        ]

        if (
            not publications
            or len(publications) > self.MAX_ITEMS
            or len(publications)
            != len(set(publications))
        ):
            raise ValueError(
                "Prendas de compra invalidas."
            )

        if not isinstance(
            order_ids,
            (list, tuple),
        ):
            raise ValueError(
                "Lista de pedidos invalida."
            )

        orders = [
            self.validate_id(value)
            for value in order_ids
        ]

        if (
            not orders
            or len(orders) > len(publications)
            or len(orders) != len(set(orders))
        ):
            raise ValueError(
                "Pedidos asociados invalidos."
            )

        document = {
            "_id": ObjectId(checkout_id),
            "buyer_id": buyer_id,
            "idempotency_key": idempotency_key,
            "request_fingerprint": request_fingerprint,
            "payment_method": payment_method,
            "publication_ids": publications,
            "order_ids": orders,
            "item_count": len(publications),
            "order_count": len(orders),
            "total_cents": total_cents,
            "currency": "USD",
            "simulated": True,
            "created_at": datetime.now(
                timezone.utc
            ),
        }

        result = await self.collection.insert_one(
            document,
            session=session,
        )

        document["_id"] = result.inserted_id

        return document

    async def find_by_id(
        self,
        checkout_id,
        session=None,
    ):
        checkout_id = self.validate_id(
            checkout_id
        )

        return await self.collection.find_one(
            {
                "_id": ObjectId(checkout_id),
                "simulated": True,
            },
            session=session,
        )

    async def find_by_buyer_and_id(
        self,
        buyer_id,
        checkout_id,
        session=None,
    ):
        buyer_id = self.validate_id(
            buyer_id
        )

        checkout_id = self.validate_id(
            checkout_id
        )

        return await self.collection.find_one(
            {
                "_id": ObjectId(checkout_id),
                "buyer_id": buyer_id,
                "simulated": True,
            },
            session=session,
        )

    async def find_by_idempotency_key(
        self,
        buyer_id,
        idempotency_key,
        session=None,
    ):
        buyer_id = self.validate_id(
            buyer_id
        )

        idempotency_key = self.validate_key(
            idempotency_key
        )

        return await self.collection.find_one(
            {
                "buyer_id": buyer_id,
                "idempotency_key": idempotency_key,
                "simulated": True,
            },
            session=session,
        )

    async def find_by_buyer(
        self,
        buyer_id,
        page=1,
        page_size=20,
    ):
        buyer_id = self.validate_id(
            buyer_id
        )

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
            or page_size > 50
        ):
            raise ValueError(
                "Tamano de pagina invalido."
            )

        query = {
            "buyer_id": buyer_id,
            "simulated": True,
        }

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
