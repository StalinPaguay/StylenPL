"""Consultas avanzadas del Marketplace de StylenPL."""

import re

from backend.app.database.mongodb import database


class MarketplaceRepository:

    def __init__(self):
        self.collection = database["exchanges"]

    @staticmethod
    def build_pipeline(filters):
        query = {
            "status": "disponible",
        }

        if filters.mode:
            query["mode"] = filters.mode

        if filters.mode == "intercambio":
            query.pop("mode", None)

            query["$or"] = [
                {"mode": "intercambio"},
                {"mode": {"$exists": False}},
            ]

        if filters.condition:
            if filters.condition == "bueno":
                query["$and"] = [
                    {
                        "$or": [
                            {"condition": "bueno"},
                            {"condition": {"$exists": False}},
                        ]
                    }
                ]
            else:
                query["condition"] = filters.condition

        requires_price = (
            filters.min_price_cents is not None
            or filters.max_price_cents is not None
            or filters.sort in {
                "precio_asc",
                "precio_desc",
            }
        )

        if requires_price:
            price = {
                "$type": "number",
                "$gt": 0,
            }

            if filters.min_price_cents is not None:
                price["$gte"] = filters.min_price_cents

            if filters.max_price_cents is not None:
                price["$lte"] = filters.max_price_cents

            query["price_cents"] = price

        pipeline = [
            {"$match": query},
            {
                "$addFields": {
                    "_clothing_object_id": {
                        "$convert": {
                            "input": "$clothing_id",
                            "to": "objectId",
                            "onError": None,
                            "onNull": None,
                        }
                    }
                }
            },
            {
                "$lookup": {
                    "from": "clothing",
                    "localField": "_clothing_object_id",
                    "foreignField": "_id",
                    "as": "clothing",
                }
            },
            {
                "$unwind": "$clothing"
            },
            {
                "$match": {
                    "$expr": {
                        "$eq": [
                            "$owner_id",
                            "$clothing.owner_id",
                        ]
                    }
                }
            },
        ]

        clothing_query = {}

        if filters.category:
            clothing_query["clothing.category"] = (
                filters.category
            )

        if filters.size:
            clothing_query["clothing.size"] = {
                "$regex": "^" + re.escape(filters.size) + "$",
                "$options": "i",
            }

        if filters.color:
            clothing_query["clothing.color"] = {
                "$regex": "^" + re.escape(filters.color) + "$",
                "$options": "i",
            }

        if filters.search:
            pattern = {
                "$regex": re.escape(filters.search),
                "$options": "i",
            }

            clothing_query["$or"] = [
                {"title": pattern},
                {"description": pattern},
                {"clothing.name": pattern},
                {"clothing.description": pattern},
            ]

        if clothing_query:
            pipeline.append({
                "$match": clothing_query
            })

        sort_options = {
            "recientes": {
                "created_at": -1,
                "_id": -1,
            },
            "antiguos": {
                "created_at": 1,
                "_id": 1,
            },
            "precio_asc": {
                "price_cents": 1,
                "_id": 1,
            },
            "precio_desc": {
                "price_cents": -1,
                "_id": -1,
            },
        }

        skip = (
            filters.page - 1
        ) * filters.page_size

        pipeline.append({
            "$facet": {
                "items": [
                    {
                        "$sort": sort_options[filters.sort]
                    },
                    {"$skip": skip},
                    {"$limit": filters.page_size},
                    {
                        "$project": {
                            "_clothing_object_id": 0,
                        }
                    },
                ],
                "metadata": [
                    {"$count": "total"}
                ],
            }
        })

        return pipeline

    async def search(self, filters):
        pipeline = self.build_pipeline(filters)

        facet = pipeline.pop()["$facet"]

        count_pipeline = pipeline + [
            {"$count": "total"}
        ]

        count_cursor = await self.collection.aggregate(
            count_pipeline,
            allowDiskUse=True,
        )

        count_results = await count_cursor.to_list(
            length=1
        )

        total = (
            count_results[0]["total"]
            if count_results else 0
        )

        items_pipeline = pipeline + facet["items"]

        items_cursor = await self.collection.aggregate(
            items_pipeline,
            allowDiskUse=True,
        )

        items = await items_cursor.to_list(
            length=filters.page_size
        )

        return {
            "items": items,
            "total": total,
        }

    async def get_filter_options(self):
        pipeline = [
            {
                "$match": {
                    "status": "disponible",
                }
            },
            {
                "$addFields": {
                    "_clothing_object_id": {
                        "$convert": {
                            "input": "$clothing_id",
                            "to": "objectId",
                            "onError": None,
                            "onNull": None,
                        }
                    }
                }
            },
            {
                "$lookup": {
                    "from": "clothing",
                    "localField": "_clothing_object_id",
                    "foreignField": "_id",
                    "as": "clothing",
                }
            },
            {"$unwind": "$clothing"},
            {
                "$match": {
                    "$expr": {
                        "$eq": [
                            "$owner_id",
                            "$clothing.owner_id",
                        ]
                    }
                }
            },
            {
                "$group": {
                    "_id": None,
                    "sizes": {
                        "$addToSet": "$clothing.size"
                    },
                    "colors": {
                        "$addToSet": "$clothing.color"
                    },
                }
            },
        ]

        cursor = await self.collection.aggregate(
            pipeline
        )

        results = await cursor.to_list(length=1)

        if not results:
            return {
                "sizes": [],
                "colors": [],
            }

        result = results[0]

        return {
            "sizes": sorted(
                value
                for value in result.get("sizes", [])
                if isinstance(value, str) and value.strip()
            ),
            "colors": sorted(
                value
                for value in result.get("colors", [])
                if isinstance(value, str) and value.strip()
            ),
        }
