"""Persistent checkout cancellation repository."""

from datetime import datetime, timezone
import re

from bson import ObjectId

from backend.app.schemas.checkout_resolution import (
    CheckoutCancellationRecord,
)

from backend.app.database.mongodb import database


class CheckoutResolutionRepository:
    """Stores durable cancellation markers.

    Cancellation and checkout creation must share
    the same buyer transaction guard.
    """

    KEY_PATTERN = re.compile(
        r"^[a-zA-Z0-9_-]{16,100}$"
    )

    FINGERPRINT_PATTERN = re.compile(
        r"^[a-f0-9]{64}$"
    )

    def __init__(self):
        self.collection = database["checkout_cancellations"]

    @staticmethod
    def validate_buyer_id(buyer_id):
        if (
            not isinstance(buyer_id, str)
            or not ObjectId.is_valid(buyer_id)
        ):
            raise ValueError("Identificador invalido.")

        return str(ObjectId(buyer_id))

    @classmethod
    def validate_key(cls, key):
        if (
            not isinstance(key, str)
            or cls.KEY_PATTERN.fullmatch(key) is None
        ):
            raise ValueError(
                "Clave de idempotencia invalida."
            )

        return key

    @classmethod
    def validate_fingerprint(cls, fingerprint):
        if (
            not isinstance(fingerprint, str)
            or cls.FINGERPRINT_PATTERN.fullmatch(
                fingerprint
            ) is None
        ):
            raise ValueError(
                "Huella de solicitud invalida."
            )

        return fingerprint

    @staticmethod
    def require_transaction(session):
        if (
            session is None
            or not session.in_transaction
        ):
            raise RuntimeError(
                "La anulacion requiere una transaccion activa."
            )

    async def ensure_indexes(self):
        await self.collection.create_index(
            [
                ("buyer_id", 1),
                ("idempotency_key", 1),
            ],
            unique=True,
            name="unique_buyer_checkout_cancellation",
        )

        await self.collection.create_index(
            [
                ("buyer_id", 1),
                ("cancelled_at", -1),
            ],
            name="checkout_cancellations_buyer_history",
        )

    @staticmethod
    def serialize_record(document):
        if document is None:
            return None

        data = dict(document)
        data.pop("_id", None)

        cancelled_at = data.get("cancelled_at")

        # MongoDB can decode UTC dates without tzinfo.
        if (
            isinstance(cancelled_at, datetime)
            and cancelled_at.tzinfo is None
        ):
            data["cancelled_at"] = cancelled_at.replace(
                tzinfo=timezone.utc
            )

        return CheckoutCancellationRecord.model_validate(
            data
        )

    async def find_by_key(
        self,
        buyer_id,
        idempotency_key,
        session=None,
    ):
        buyer_id = self.validate_buyer_id(
            buyer_id
        )

        idempotency_key = self.validate_key(
            idempotency_key
        )

        document = await self.collection.find_one(
            {
                "buyer_id": buyer_id,
                "idempotency_key": idempotency_key,
            },
            session=session,
        )

        return self.serialize_record(document)

    async def is_cancelled(
        self,
        buyer_id,
        idempotency_key,
        session=None,
    ):
        record = await self.find_by_key(
            buyer_id,
            idempotency_key,
            session=session,
        )

        return record is not None

    async def create_cancellation(
        self,
        buyer_id,
        idempotency_key,
        request_fingerprint,
        session,
    ):
        self.require_transaction(session)

        buyer_id = self.validate_buyer_id(
            buyer_id
        )

        idempotency_key = self.validate_key(
            idempotency_key
        )

        request_fingerprint = self.validate_fingerprint(
            request_fingerprint
        )

        existing = await self.find_by_key(
            buyer_id,
            idempotency_key,
            session=session,
        )

        if existing is not None:
            if (
                existing.request_fingerprint
                != request_fingerprint
            ):
                raise ValueError(
                    "La clave pertenece a otra solicitud."
                )

            return existing

        record = CheckoutCancellationRecord(
            buyer_id=buyer_id,
            idempotency_key=idempotency_key,
            request_fingerprint=request_fingerprint,
            cancelled_at=datetime.now(timezone.utc),
        )

        document = record.model_dump(
            mode="python"
        )

        await self.collection.insert_one(
            document,
            session=session,
        )

        return record
