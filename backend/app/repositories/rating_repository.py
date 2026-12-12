"""Persistence layer for ratings and reputation."""

from datetime import datetime, timezone

from bson import ObjectId
from pymongo import ASCENDING, DESCENDING, ReturnDocument

from backend.app.database.mongodb import database


class RatingRepository:
    def __init__(self, collection=None):
        self.collection = (
            collection
            if collection is not None
            else database["ratings"]
        )

    async def ensure_indexes(self):
        await self.collection.create_index(
            [
                ("resource_type", ASCENDING),
                ("resource_id", ASCENDING),
                ("author_id", ASCENDING),
            ],
            unique=True,
            name="unique_rating_per_operation_author",
        )

        await self.collection.create_index(
            [
                ("recipient_id", ASCENDING),
                ("status", ASCENDING),
                ("created_at", DESCENDING),
                ("_id", DESCENDING),
            ],
            name="rating_recipient_history",
        )

        await self.collection.create_index(
            [
                ("author_id", ASCENDING),
                ("created_at", DESCENDING),
                ("_id", DESCENDING),
            ],
            name="rating_author_history",
        )

        await self.collection.create_index(
            [
                ("status", ASCENDING),
                ("created_at", DESCENDING),
                ("_id", DESCENDING),
            ],
            name="rating_moderation_history",
        )

    @staticmethod
    def validate_id(value):
        if (
            not isinstance(value, str)
            or len(value) != 24
            or not ObjectId.is_valid(value)
            or value != value.lower()
        ):
            raise ValueError("Identificador invalido")

        return value

    @staticmethod
    def validate_resource(resource_type):
        if resource_type not in {"order", "exchange"}:
            raise ValueError("Tipo de operacion invalido")

        return resource_type

    @staticmethod
    def validate_status(status):
        if status not in {"publicada", "oculta"}:
            raise ValueError("Estado de calificacion invalido")

        return status

    @staticmethod
    def validate_pagination(page, page_size):
        if type(page) is not int or not 1 <= page <= 10000:
            raise ValueError("Pagina invalida")

        if type(page_size) is not int or not 1 <= page_size <= 50:
            raise ValueError("Tamano de pagina invalido")

    async def create(self, document, session=None):
        data = dict(document)

        author_id = self.validate_id(data["author_id"])
        recipient_id = self.validate_id(data["recipient_id"])

        if author_id == recipient_id:
            raise ValueError("Autocalificacion prohibida")

        self.validate_id(data["resource_id"])
        self.validate_resource(data["resource_type"])

        score = data["score"]

        if type(score) is not int or not 1 <= score <= 5:
            raise ValueError("Puntuacion invalida")

        comment = data.get("comment", "")

        if not isinstance(comment, str) or len(comment) > 500:
            raise ValueError("Comentario invalido")

        allowed_roles = {
            "order": {"comprador", "vendedor"},
            "exchange": {"propietario", "solicitante"},
        }

        if data["author_role"] not in allowed_roles[data["resource_type"]]:
            raise ValueError("Participante invalido")

        record = {
            "author_id": author_id,
            "recipient_id": recipient_id,
            "resource_type": data["resource_type"],
            "resource_id": data["resource_id"],
            "author_role": data["author_role"],
            "score": score,
            "comment": comment.strip(),
            "status": "publicada",
            "created_at": datetime.now(timezone.utc),
        }

        result = await self.collection.insert_one(
            record,
            session=session,
        )

        record["_id"] = result.inserted_id

        return record

    async def find_by_id(self, rating_id, session=None):
        self.validate_id(rating_id)

        return await self.collection.find_one(
            {"_id": ObjectId(rating_id)},
            session=session,
        )

    async def find_by_operation_author(
        self,
        resource_type,
        resource_id,
        author_id,
        session=None,
    ):
        self.validate_resource(resource_type)
        self.validate_id(resource_id)
        self.validate_id(author_id)

        return await self.collection.find_one(
            {
                "resource_type": resource_type,
                "resource_id": resource_id,
                "author_id": author_id,
            },
            session=session,
        )

    async def _paginate(
        self,
        query,
        page,
        page_size,
        session=None,
    ):
        self.validate_pagination(page, page_size)

        total = await self.collection.count_documents(
            query,
            session=session,
        )

        cursor = self.collection.find(
            query,
            session=session,
        ).sort(
            [
                ("created_at", DESCENDING),
                ("_id", DESCENDING),
            ]
        ).skip(
            (page - 1) * page_size
        ).limit(page_size)

        items = await cursor.to_list(length=page_size)

        return items, total

    async def list_received(
        self,
        user_id,
        page=1,
        page_size=20,
        session=None,
    ):
        self.validate_id(user_id)

        return await self._paginate(
            {
                "recipient_id": user_id,
                "status": "publicada",
            },
            page,
            page_size,
            session=session,
        )

    async def list_sent(
        self,
        user_id,
        page=1,
        page_size=20,
        session=None,
    ):
        self.validate_id(user_id)

        return await self._paginate(
            {"author_id": user_id},
            page,
            page_size,
            session=session,
        )

    async def list_public(
        self,
        user_id,
        page=1,
        page_size=20,
        session=None,
    ):
        return await self.list_received(
            user_id,
            page,
            page_size,
            session=session,
        )

    async def get_reputation(
        self,
        user_id,
        session=None,
    ):
        self.validate_id(user_id)

        pipeline = [
            {
                "$match": {
                    "recipient_id": user_id,
                    "status": "publicada",
                }
            },
            {
                "$group": {
                    "_id": "$score",
                    "count": {"$sum": 1},
                }
            },
        ]

        import inspect

        cursor = self.collection.aggregate(
            pipeline,
            session=session,
        )

        if inspect.isawaitable(cursor):
            cursor = await cursor

        rows = await cursor.to_list(length=5)

        distribution = {
            "one": 0,
            "two": 0,
            "three": 0,
            "four": 0,
            "five": 0,
        }

        labels = {
            1: "one",
            2: "two",
            3: "three",
            4: "four",
            5: "five",
        }

        total = 0
        weighted_sum = 0

        for row in rows:
            score = row["_id"]
            count = row["count"]

            if type(score) is not int or score not in labels:
                raise ValueError("Puntuacion persistida invalida")

            if type(count) is not int or count < 0:
                raise ValueError("Contador persistido invalido")

            distribution[labels[score]] = count
            total += count
            weighted_sum += score * count

        return {
            "user_id": user_id,
            "total_ratings": total,
            "average_score": (
                round(weighted_sum / total, 2)
                if total
                else None
            ),
            "distribution": distribution,
        }

    async def list_for_admin(
        self,
        page=1,
        page_size=20,
        status=None,
        resource_type=None,
        session=None,
        score=None,
    ):
        query = {}

        if score is not None:
            if type(score) is not int or not 1 <= score <= 5:
                raise ValueError("Puntuacion invalida")

            query["score"] = score

        if status is not None:
            query["status"] = self.validate_status(status)

        if resource_type is not None:
            query["resource_type"] = self.validate_resource(
                resource_type
            )

        return await self._paginate(
            query,
            page,
            page_size,
            session=session,
        )

    async def moderate(
        self,
        rating_id,
        expected_status,
        new_status,
        admin_id,
        reason,
        session=None,
    ):
        self.validate_id(rating_id)
        self.validate_id(admin_id)
        self.validate_status(expected_status)
        self.validate_status(new_status)

        if expected_status == new_status:
            raise ValueError("La calificacion ya tiene ese estado")

        if not isinstance(reason, str):
            raise ValueError("Motivo invalido")

        reason = reason.strip()

        if not 5 <= len(reason) <= 300:
            raise ValueError("Motivo invalido")

        return await self.collection.find_one_and_update(
            {
                "_id": ObjectId(rating_id),
                "status": expected_status,
            },
            {
                "$set": {
                    "status": new_status,
                    "moderated_by": admin_id,
                    "moderation_reason": reason,
                    "moderated_at": datetime.now(timezone.utc),
                }
            },
            return_document=ReturnDocument.AFTER,
            session=session,
        )
