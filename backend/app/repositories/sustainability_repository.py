"""Read-only persistence for personal sustainability."""

from bson import ObjectId

from backend.app.database.mongodb import database


class SustainabilityRepository:
    def __init__(self, db=None):
        self.db = database if db is None else db
        self.orders = self.db["orders"]
        self.requests = self.db["exchange_requests"]

    @staticmethod
    def validate_user_id(user_id):
        if (
            not isinstance(user_id, str)
            or not ObjectId.is_valid(user_id)
        ):
            raise ValueError("Identificador invalido.")

        return str(ObjectId(user_id))

    @staticmethod
    def exchange_pipeline(user_id):
        return [
            {
                "$match": {
                    "status": "aceptada",
                    "$or": [
                        {"owner_id": user_id},
                        {"requester_id": user_id},
                    ],
                }
            },
            {
                "$project": {
                    "owner_id": 1,
                    "publication_id": {
                        "$convert": {
                            "input": "$exchange_id",
                            "to": "objectId",
                            "onError": None,
                            "onNull": None,
                        }
                    },
                }
            },
            {
                "$match": {
                    "publication_id": {"$ne": None},
                }
            },
            {
                "$lookup": {
                    "from": "exchanges",
                    "localField": "publication_id",
                    "foreignField": "_id",
                    "as": "publication",
                }
            },
            {"$unwind": "$publication"},
            {
                "$match": {
                    "publication.status": "intercambiado",
                    "$expr": {
                        "$eq": [
                            "$owner_id",
                            "$publication.owner_id",
                        ]
                    },
                }
            },
            {
                "$group": {
                    "_id": "$publication._id",
                    "garment": {
                        "$first": "$publication.clothing_id",
                    },
                }
            },
        ]

    @staticmethod
    def order_filter(user_id):
        return {
            "status": "entregado",
            "$or": [
                {"buyer_id": user_id},
                {"seller_id": user_id},
            ],
        }

    async def order_statistics(self, user_id):
        cursor = await self.orders.aggregate([
            {"$match": self.order_filter(user_id)},
            {
                "$project": {
                    "purchase": {
                        "$eq": ["$buyer_id", user_id],
                    },
                    "quantity": {"$size": "$items"},
                }
            },
            {
                "$group": {
                    "_id": "$purchase",
                    "orders": {"$sum": 1},
                    "items": {"$sum": "$quantity"},
                }
            },
        ])

        result = {
            "delivered_purchases": 0,
            "delivered_sales": 0,
            "purchased_items": 0,
            "sold_items": 0,
        }

        async for row in cursor:
            if row["_id"]:
                result["delivered_purchases"] = row["orders"]
                result["purchased_items"] = row["items"]
            else:
                result["delivered_sales"] = row["orders"]
                result["sold_items"] = row["items"]

        return result

    async def exchange_statistics(self, user_id):
        pipeline = self.exchange_pipeline(user_id)
        pipeline.append({"$count": "total"})

        cursor = await self.requests.aggregate(
            pipeline,
            allowDiskUse=True,
        )

        rows = await cursor.to_list(length=1)

        return rows[0]["total"] if rows else 0

    async def distinct_garments(self, user_id):
        pipeline = self.exchange_pipeline(user_id)

        pipeline.extend([
            {"$project": {"garment": 1}},
            {
                "$unionWith": {
                    "coll": "orders",
                    "pipeline": [
                        {"$match": self.order_filter(user_id)},
                        {"$unwind": "$items"},
                        {
                            "$project": {
                                "garment": "$items.clothing_id",
                            }
                        },
                    ],
                }
            },
            {
                "$project": {
                    "garment": {
                        "$convert": {
                            "input": "$garment",
                            "to": "string",
                            "onError": None,
                            "onNull": None,
                        }
                    }
                }
            },
            {
                "$match": {
                    "garment": {"$nin": [None, ""]},
                }
            },
            {"$group": {"_id": "$garment"}},
            {"$count": "total"},
        ])

        cursor = await self.requests.aggregate(
            pipeline,
            allowDiskUse=True,
        )

        rows = await cursor.to_list(length=1)

        return rows[0]["total"] if rows else 0

    async def get_statistics(self, user_id):
        user_id = self.validate_user_id(user_id)

        orders = await self.order_statistics(user_id)
        exchanges = await self.exchange_statistics(user_id)
        distinct = await self.distinct_garments(user_id)

        return {
            **orders,
            "completed_exchanges": exchanges,
            "distinct_circulated_garments": distinct,
        }
