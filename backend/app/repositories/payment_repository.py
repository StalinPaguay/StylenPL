from datetime import datetime, timezone
from uuid import uuid4

from bson import ObjectId
from pymongo import ASCENDING, DESCENDING, ReturnDocument

from backend.app.database.mongodb import database


class PaymentRepository:
    """Persistence layer for simulated payments."""

    MAX_AMOUNT_CENTS = 50000000

    VALID_METHODS = frozenset({
        "tarjeta_simulada",
        "transferencia_simulada",
        "efectivo_simulado",
    })

    VALID_STATUSES = frozenset({
        "pendiente",
        "confirmado",
        "rechazado",
        "reembolsado",
    })

    VALID_TRANSITIONS = {
        "pendiente": frozenset({
            "confirmado",
            "rechazado",
        }),
        "confirmado": frozenset({
            "reembolsado",
        }),
        "rechazado": frozenset(),
        "reembolsado": frozenset(),
    }

    def __init__(self):
        self.collection = database["payments"]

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

    @staticmethod
    def generate_reference():
        return (
            "SIM-STYLENPL-"
            + uuid4().hex.upper()
        )

    async def ensure_indexes(self):
        await self.collection.create_index(
            [("order_id", ASCENDING)],
            unique=True,
            name="unique_payment_order",
        )

        await self.collection.create_index(
            [("reference", ASCENDING)],
            unique=True,
            name="unique_payment_reference",
        )

        await self.collection.create_index(
            [
                ("checkout_id", ASCENDING),
                ("created_at", ASCENDING),
            ],
            name="payments_checkout_created",
        )

        await self.collection.create_index(
            [
                ("buyer_id", ASCENDING),
                ("created_at", DESCENDING),
            ],
            name="payments_buyer_created",
        )

        await self.collection.create_index(
            [
                ("status", ASCENDING),
                ("created_at", DESCENDING),
            ],
            name="payments_status_created",
        )

    async def create(
        self,
        order_id,
        checkout_id,
        buyer_id,
        method,
        amount_cents,
        session,
        status="confirmado",
    ):
        self.require_transaction(session)

        order_id = self.validate_id(order_id)
        checkout_id = self.validate_id(checkout_id)
        buyer_id = self.validate_id(buyer_id)

        if method not in self.VALID_METHODS:
            raise ValueError(
                "Metodo de pago invalido."
            )

        if status not in {
            "pendiente",
            "confirmado",
            "rechazado",
        }:
            raise ValueError(
                "Estado inicial de pago invalido."
            )

        if (
            type(amount_cents) is not int
            or amount_cents < 1
            or amount_cents > self.MAX_AMOUNT_CENTS
        ):
            raise ValueError(
                "Importe de pago invalido."
            )

        now = datetime.now(timezone.utc)

        document = {
            "_id": ObjectId(),
            "order_id": order_id,
            "checkout_id": checkout_id,
            "buyer_id": buyer_id,
            "method": method,
            "status": status,
            "amount_cents": amount_cents,
            "currency": "USD",
            "simulated": True,
            "reference": self.generate_reference(),
            "created_at": now,
            "updated_at": now,
            "version": 0,
        }

        result = await self.collection.insert_one(
            document,
            session=session,
        )

        document["_id"] = result.inserted_id

        return document

    async def find_by_id(
        self,
        payment_id,
        session=None,
    ):
        payment_id = self.validate_id(
            payment_id
        )

        return await self.collection.find_one(
            {
                "_id": ObjectId(payment_id),
                "simulated": True,
            },
            session=session,
        )

    async def find_by_order(
        self,
        order_id,
        session=None,
    ):
        order_id = self.validate_id(order_id)

        return await self.collection.find_one(
            {
                "order_id": order_id,
                "simulated": True,
            },
            session=session,
        )

    async def find_by_buyer_and_order(
        self,
        buyer_id,
        order_id,
        session=None,
    ):
        buyer_id = self.validate_id(buyer_id)
        order_id = self.validate_id(order_id)

        return await self.collection.find_one(
            {
                "buyer_id": buyer_id,
                "order_id": order_id,
                "simulated": True,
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
                "simulated": True,
            },
            session=session,
        ).sort([
            ("created_at", ASCENDING),
            ("_id", ASCENDING),
        ])

        return await cursor.to_list(length=50)

    async def update_status_if_current(
        self,
        payment_id,
        expected_status,
        new_status,
        session,
    ):
        self.require_transaction(session)

        payment_id = self.validate_id(
            payment_id
        )

        allowed = self.VALID_TRANSITIONS.get(
            expected_status,
            frozenset(),
        )

        if new_status not in allowed:
            raise ValueError(
                "Transicion de pago no permitida."
            )

        return await self.collection.find_one_and_update(
            {
                "_id": ObjectId(payment_id),
                "status": expected_status,
                "simulated": True,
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
