"""Repositorio persistente de favoritos de StylenPL."""

from datetime import datetime, timezone

from bson import ObjectId
from pymongo import ASCENDING, DESCENDING, ReturnDocument
from pymongo.errors import DuplicateKeyError

from backend.app.database.mongodb import database


class FavoriteRepository:
    """Persistencia de favoritos por usuario."""

    def __init__(self, collection=None):
        self.collection = (
            collection
            if collection is not None
            else database["favorites"]
        )

    @staticmethod
    def validate_id(value):
        if (
            not isinstance(value, str)
            or not ObjectId.is_valid(value)
        ):
            raise ValueError("Identificador invalido.")

        return str(ObjectId(value))

    @staticmethod
    def validate_pagination(page, page_size):
        if (
            type(page) is not int
            or type(page_size) is not int
            or not 1 <= page <= 10000
            or not 1 <= page_size <= 100
        ):
            raise ValueError("Paginacion invalida.")

        return (page - 1) * page_size

    def build_query(self, user_id, publication_id):
        return {
            "user_id": self.validate_id(user_id),
            "publication_id": self.validate_id(
                publication_id
            ),
        }

    async def ensure_indexes(self):
        await self.collection.create_index(
            [
                ("user_id", ASCENDING),
                ("publication_id", ASCENDING),
            ],
            unique=True,
            name="unique_favorite_user_publication",
        )

        await self.collection.create_index(
            [
                ("user_id", ASCENDING),
                ("created_at", DESCENDING),
                ("_id", DESCENDING),
            ],
            name="favorites_user_history",
        )

    async def find_item(
        self,
        user_id,
        publication_id,
        session=None,
    ):
        query = self.build_query(
            user_id,
            publication_id,
        )

        return await self.collection.find_one(
            query,
            session=session,
        )

    async def count_by_user(
        self,
        user_id,
        session=None,
    ):
        user_id = self.validate_id(user_id)

        return await self.collection.count_documents(
            {"user_id": user_id},
            session=session,
        )

    async def find_by_user(
        self,
        user_id,
        page=1,
        page_size=20,
        session=None,
    ):
        user_id = self.validate_id(user_id)

        skip = self.validate_pagination(
            page,
            page_size,
        )

        cursor = self.collection.find(
            {"user_id": user_id},
            session=session,
        ).sort(
            [
                ("created_at", DESCENDING),
                ("_id", DESCENDING),
            ]
        ).skip(skip).limit(page_size)

        return await cursor.to_list(
            length=page_size
        )

    async def find_publication_ids(
        self,
        user_id,
        publication_ids,
        session=None,
    ):
        user_id = self.validate_id(user_id)

        if (
            not isinstance(publication_ids, (list, tuple))
            or len(publication_ids) > 100
        ):
            raise ValueError(
                "Consulta de favoritos invalida."
            )

        identifiers = sorted({
            self.validate_id(value)
            for value in publication_ids
        })

        if not identifiers:
            return []

        cursor = self.collection.find(
            {
                "user_id": user_id,
                "publication_id": {
                    "$in": identifiers,
                },
            },
            {
                "_id": 0,
                "publication_id": 1,
            },
            session=session,
        )

        documents = await cursor.to_list(
            length=len(identifiers)
        )

        return sorted({
            document["publication_id"]
            for document in documents
        })

    async def add_item(
        self,
        user_id,
        publication_id,
        session=None,
    ):
        query = self.build_query(
            user_id,
            publication_id,
        )

        try:
            return await self.collection.find_one_and_update(
                query,
                {
                    "$setOnInsert": {
                        **query,
                        "created_at": datetime.now(
                            timezone.utc
                        ),
                    },
                },
                upsert=True,
                return_document=ReturnDocument.AFTER,
                session=session,
            )

        except DuplicateKeyError:
            if (
                session is not None
                and session.in_transaction
            ):
                raise

            existing = await self.collection.find_one(
                query,
                session=session,
            )

            if existing is None:
                raise

            return existing

    async def remove_item(
        self,
        user_id,
        publication_id,
        session=None,
    ):
        query = self.build_query(
            user_id,
            publication_id,
        )

        result = await self.collection.delete_one(
            query,
            session=session,
        )

        return result.deleted_count == 1
