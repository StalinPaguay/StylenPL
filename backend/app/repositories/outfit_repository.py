"""Persistencia de conjuntos personales en MongoDB."""

from bson import ObjectId
from pymongo import DESCENDING, ReturnDocument

from backend.app.database.mongodb import database


class OutfitRepository:

    def __init__(self):
        self.collection = database["outfits"]

    async def ensure_indexes(self):
        await self.collection.create_index(
            [("owner_id", 1), ("updated_at", DESCENDING)]
        )
        await self.collection.create_index(
            [("owner_id", 1), ("planned_date", 1)]
        )

    async def create(self, document):
        result = await self.collection.insert_one(document)
        return await self.collection.find_one(
            {"_id": result.inserted_id}
        )

    async def find_by_owner(self, owner_id):
        cursor = self.collection.find(
            {"owner_id": owner_id}
        ).sort("updated_at", DESCENDING)

        return await cursor.to_list(length=None)

    async def find_by_id_and_owner(self, outfit_id, owner_id):
        if not ObjectId.is_valid(outfit_id):
            return None

        return await self.collection.find_one({
            "_id": ObjectId(outfit_id),
            "owner_id": owner_id,
        })

    async def update(self, outfit_id, owner_id, changes):
        if not ObjectId.is_valid(outfit_id):
            return None

        return await self.collection.find_one_and_update(
            {
                "_id": ObjectId(outfit_id),
                "owner_id": owner_id,
            },
            {"$set": changes},
            return_document=ReturnDocument.AFTER,
        )

    async def delete(self, outfit_id, owner_id):
        if not ObjectId.is_valid(outfit_id):
            return False

        result = await self.collection.delete_one({
            "_id": ObjectId(outfit_id),
            "owner_id": owner_id,
        })

        return result.deleted_count == 1
