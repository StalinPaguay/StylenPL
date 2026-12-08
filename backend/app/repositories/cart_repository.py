"""Repositorio persistente del carrito de StylenPL."""

from datetime import datetime, timezone

from bson import ObjectId
from pymongo import ASCENDING, DESCENDING
from pymongo.errors import DuplicateKeyError

from backend.app.database.mongodb import database


class CartRepository:

    MAX_ITEMS = 50

    def __init__(self):
        self.collection = database["cart_items"]

    @staticmethod
    def validate_id(value):
        if not isinstance(value, str):
            raise ValueError("Identificador invalido.")

        if not ObjectId.is_valid(value):
            raise ValueError("Identificador invalido.")

        return str(ObjectId(value))

    async def ensure_indexes(self):
        await self.collection.create_index(
            [
                ("user_id", ASCENDING),
                ("publication_id", ASCENDING),
            ],
            unique=True,
            name="unique_cart_user_publication",
        )

        await self.collection.create_index(
            [
                ("user_id", ASCENDING),
                ("created_at", DESCENDING),
            ],
            name="cart_user_created_at",
        )

        # Initialize transaction guards before mutations.
        from pymongo.errors import CollectionInvalid

        guard_database = self.collection.database

        try:
            await guard_database.create_collection(
                "cart_guards"
            )
        except CollectionInvalid:
            # The collection already exists.
            pass

    async def find_by_user(
        self,
        user_id,
        session=None,
    ):
        user_id = self.validate_id(user_id)

        cursor = self.collection.find(
            {"user_id": user_id},
            session=session,
        ).sort(
            [
                ("created_at", DESCENDING),
                ("_id", DESCENDING),
            ]
        )

        return await cursor.to_list(
            length=self.MAX_ITEMS + 1
        )

    async def find_item(
        self,
        user_id,
        publication_id,
        session=None,
    ):
        user_id = self.validate_id(user_id)
        publication_id = self.validate_id(
            publication_id
        )

        return await self.collection.find_one(
            {
                "user_id": user_id,
                "publication_id": publication_id,
            },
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

    async def add_item(
        self,
        user_id,
        publication_id,
        session=None,
    ):
        user_id = self.validate_id(user_id)
        publication_id = self.validate_id(
            publication_id
        )

        document = {
            "user_id": user_id,
            "publication_id": publication_id,
            "created_at": datetime.now(timezone.utc),
        }

        try:
            result = await self.collection.insert_one(
                document,
                session=session,
            )

        except DuplicateKeyError as error:
            raise ValueError(
                "La prenda ya se encuentra en el carrito."
            ) from error

        document["_id"] = result.inserted_id

        return document

    async def remove_item(
        self,
        user_id,
        publication_id,
        session=None,
    ):
        user_id = self.validate_id(user_id)
        publication_id = self.validate_id(
            publication_id
        )

        result = await self.collection.delete_one(
            {
                "user_id": user_id,
                "publication_id": publication_id,
            },
            session=session,
        )

        return result.deleted_count == 1

    async def clear(
        self,
        user_id,
        session=None,
    ):
        user_id = self.validate_id(user_id)

        result = await self.collection.delete_many(
            {"user_id": user_id},
            session=session,
        )

        return result.deleted_count

    async def remove_selected(
        self,
        user_id,
        publication_ids,
        session=None,
    ):
        user_id = self.validate_id(user_id)

        identifiers = list({
            self.validate_id(value)
            for value in publication_ids
        })

        if not identifiers:
            return 0

        result = await self.collection.delete_many(
            {
                "user_id": user_id,
                "publication_id": {
                    "$in": identifiers
                },
            },
            session=session,
        )

        return result.deleted_count
