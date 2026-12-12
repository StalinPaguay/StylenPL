"""Persistence layer for internal user notifications."""

from datetime import datetime, timezone
import re

from bson import ObjectId
from pymongo import ASCENDING, DESCENDING, ReturnDocument

from backend.app.database.mongodb import database


class NotificationRepository:
    """Manage private and transactional notification records."""

    MAX_PAGE_SIZE = 50

    VALID_TYPES = frozenset({
        "exchange_request_received",
        "exchange_request_accepted",
        "exchange_request_rejected",
        "exchange_request_cancelled",
        "exchange_completed",
        "purchase_confirmed",
        "sale_confirmed",
        "order_preparing",
        "order_shipped",
        "order_delivered",
        "rating_received",
    })

    VALID_RESOURCES = frozenset({
        "exchange_request",
        "exchange",
        "order",
        "checkout",
        "rating",
    })

    VALID_DESTINATIONS = frozenset({
        "exchanges",
        "orders",
        "profile",
    })

    EVENT_KEY_PATTERN = re.compile(
        r"^[a-zA-Z0-9:_-]{1,160}$"
    )

    def __init__(self, collection=None):
        self.collection = (
            collection
            if collection is not None
            else database["notifications"]
        )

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
    def validate_event_key(cls, value):
        if (
            not isinstance(value, str)
            or cls.EVENT_KEY_PATTERN.fullmatch(value) is None
        ):
            raise ValueError(
                "Clave de evento invalida."
            )

        return value

    @staticmethod
    def validate_text(value, max_length):
        if not isinstance(value, str):
            raise ValueError(
                "Texto de notificacion invalido."
            )

        value = value.strip()

        if not value or len(value) > max_length:
            raise ValueError(
                "Longitud de notificacion invalida."
            )

        return value

    @staticmethod
    def require_transaction(session):
        if (
            session is None
            or not session.in_transaction
        ):
            raise RuntimeError(
                "La notificacion requiere una transaccion activa."
            )

    async def ensure_indexes(self):
        await self.collection.create_index(
            [
                ("user_id", ASCENDING),
                ("event_key", ASCENDING),
            ],
            unique=True,
            name="unique_user_notification_event",
        )

        await self.collection.create_index(
            [
                ("user_id", ASCENDING),
                ("created_at", DESCENDING),
                ("_id", DESCENDING),
            ],
            name="notifications_user_history",
        )

        await self.collection.create_index(
            [
                ("user_id", ASCENDING),
                ("is_read", ASCENDING),
                ("created_at", DESCENDING),
                ("_id", DESCENDING),
            ],
            name="notifications_user_read_history",
        )

    async def create(
        self,
        *,
        user_id,
        event_key,
        notification_type,
        title,
        message,
        resource_type,
        resource_id,
        destination,
        session,
    ):
        self.require_transaction(session)

        user_id = self.validate_id(user_id)

        resource_id = self.validate_id(
            resource_id
        )

        event_key = self.validate_event_key(
            event_key
        )

        if notification_type not in self.VALID_TYPES:
            raise ValueError(
                "Tipo de notificacion invalido."
            )

        if resource_type not in self.VALID_RESOURCES:
            raise ValueError(
                "Recurso de notificacion invalido."
            )

        if destination not in self.VALID_DESTINATIONS:
            raise ValueError(
                "Destino de notificacion invalido."
            )

        title = self.validate_text(
            title,
            120,
        )

        message = self.validate_text(
            message,
            500,
        )

        query = {
            "user_id": user_id,
            "event_key": event_key,
        }

        document = {
            "user_id": user_id,
            "event_key": event_key,
            "type": notification_type,
            "title": title,
            "message": message,
            "resource_type": resource_type,
            "resource_id": resource_id,
            "destination": destination,
            "is_read": False,
            "read_at": None,
            "created_at": datetime.now(timezone.utc),
        }

        result = await self.collection.find_one_and_update(
            query,
            {
                "$setOnInsert": document,
            },
            upsert=True,
            return_document=ReturnDocument.AFTER,
            session=session,
        )

        if result is None:
            raise RuntimeError(
                "No se pudo persistir la notificacion."
            )

        immutable_fields = (
            "user_id",
            "event_key",
            "type",
            "title",
            "message",
            "resource_type",
            "resource_id",
            "destination",
        )

        if any(
            result.get(field) != document[field]
            for field in immutable_fields
        ):
            raise RuntimeError(
                "Conflicto de identidad del evento."
            )

        return result

    async def find_by_user(
        self,
        user_id,
        page=1,
        page_size=20,
        unread_only=False,
    ):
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

        if type(unread_only) is not bool:
            raise ValueError(
                "Filtro de lectura invalido."
            )

        query = {
            "user_id": user_id,
        }

        if unread_only:
            query["is_read"] = False

        total = await self.collection.count_documents(
            query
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

    async def count_unread(self, user_id):
        user_id = self.validate_id(user_id)

        return await self.collection.count_documents(
            {
                "user_id": user_id,
                "is_read": False,
            }
        )

    async def find_by_user_and_id(
        self,
        user_id,
        notification_id,
    ):
        user_id = self.validate_id(user_id)

        notification_id = self.validate_id(
            notification_id
        )

        return await self.collection.find_one(
            {
                "_id": ObjectId(notification_id),
                "user_id": user_id,
            }
        )

    async def mark_as_read(
        self,
        user_id,
        notification_id,
    ):
        user_id = self.validate_id(user_id)

        notification_id = self.validate_id(
            notification_id
        )

        query = {
            "_id": ObjectId(notification_id),
            "user_id": user_id,
            "is_read": False,
        }

        updated = await self.collection.find_one_and_update(
            query,
            {
                "$set": {
                    "is_read": True,
                    "read_at": datetime.now(
                        timezone.utc
                    ),
                },
            },
            return_document=ReturnDocument.AFTER,
        )

        if updated is not None:
            return updated

        return await self.find_by_user_and_id(
            user_id,
            notification_id,
        )

    async def mark_all_as_read(self, user_id):
        user_id = self.validate_id(user_id)

        result = await self.collection.update_many(
            {
                "user_id": user_id,
                "is_read": False,
            },
            {
                "$set": {
                    "is_read": True,
                    "read_at": datetime.now(
                        timezone.utc
                    ),
                },
            },
        )

        return result.modified_count
