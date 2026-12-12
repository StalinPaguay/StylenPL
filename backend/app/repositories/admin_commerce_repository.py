"""Read-only persistence for administrative commerce."""

from backend.app.database.mongodb import database


class AdminCommerceRepository:
    ORDER_FIELDS = {
        "_id": 1,
        "buyer_id": 1,
        "checkout_id": 1,
        "created_at": 1,
        "currency": 1,
        "items": 1,
        "payment_status": 1,
        "seller_id": 1,
        "shipping_cents": 1,
        "status": 1,
        "subtotal_cents": 1,
        "total_cents": 1,
        "updated_at": 1,
    }

    PAYMENT_FIELDS = {
        "_id": 1,
        "amount_cents": 1,
        "created_at": 1,
        "currency": 1,
        "method": 1,
        "order_id": 1,
        "reference": 1,
        "simulated": 1,
        "status": 1,
    }

    def __init__(self, db=None):
        self.db = database if db is None else db
        self.orders = self.db["orders"]
        self.payments = self.db["payments"]
        self.exchanges = self.db["exchanges"]

    @staticmethod
    def enum_value(value):
        return getattr(value, "value", value)

    @staticmethod
    def validate_pagination(page, page_size):
        if type(page) is not int or not 1 <= page <= 10000:
            raise ValueError("Pagina invalida.")

        if type(page_size) is not int or not 1 <= page_size <= 50:
            raise ValueError("Tamano de pagina invalido.")

    async def paginate(
        self,
        collection,
        filters,
        projection,
        page,
        page_size,
    ):
        self.validate_pagination(page, page_size)

        pipeline = [
            {"$match": filters},
            {
                "$facet": {
                    "items": [
                        {"$sort": {"created_at": -1, "_id": -1}},
                        {"$skip": (page - 1) * page_size},
                        {"$limit": page_size},
                        {"$project": projection},
                    ],
                    "metadata": [
                        {"$count": "total"},
                    ],
                }
            },
        ]

        cursor = await collection.aggregate(pipeline)
        rows = await cursor.to_list(length=1)

        result = rows[0] if rows else {}
        metadata = result.get("metadata", [])
        total = metadata[0]["total"] if metadata else 0

        total_pages = (
            total + page_size - 1
        ) // page_size

        return {
            "items": result.get("items", []),
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": total_pages,
            "has_next": page < total_pages,
            "has_previous": page > 1,
        }

    async def list_orders(
        self,
        page=1,
        page_size=20,
        status=None,
        payment_status=None,
    ):
        filters = {}

        if status is not None:
            filters["status"] = self.enum_value(status)

        if payment_status is not None:
            filters["payment_status"] = self.enum_value(
                payment_status
            )

        return await self.paginate(
            self.orders,
            filters,
            self.ORDER_FIELDS,
            page,
            page_size,
        )

    async def list_payments(
        self,
        page=1,
        page_size=20,
        status=None,
        method=None,
    ):
        filters = {}

        if status is not None:
            filters["status"] = self.enum_value(status)

        if method is not None:
            filters["method"] = self.enum_value(method)

        return await self.paginate(
            self.payments,
            filters,
            self.PAYMENT_FIELDS,
            page,
            page_size,
        )

    @staticmethod
    async def distribution(collection, field, values):
        cursor = await collection.aggregate([
            {
                "$group": {
                    "_id": "$" + field,
                    "count": {"$sum": 1},
                }
            }
        ])

        result = dict.fromkeys(values, 0)

        async for row in cursor:
            key = row["_id"]

            if key not in result:
                raise RuntimeError(
                    "Estado comercial no reconocido."
                )

            result[key] = row["count"]

        return result

    async def payment_statistics(self):
        cursor = await self.payments.aggregate([
            {
                "$group": {
                    "_id": {
                        "status": "$status",
                        "method": "$method",
                    },
                    "count": {"$sum": 1},
                    "amount": {"$sum": "$amount_cents"},
                }
            }
        ])

        statuses = dict.fromkeys(
            (
                "pendiente",
                "confirmado",
                "rechazado",
                "reembolsado",
            ),
            0,
        )

        methods = dict.fromkeys(
            (
                "tarjeta_simulada",
                "transferencia_simulada",
                "efectivo_simulado",
            ),
            0,
        )

        confirmed = 0
        refunded = 0

        async for row in cursor:
            status = row["_id"]["status"]
            method = row["_id"]["method"]

            if status not in statuses or method not in methods:
                raise RuntimeError(
                    "Registro de pago no reconocido."
                )

            statuses[status] += row["count"]
            methods[method] += row["count"]

            if status == "confirmado":
                confirmed += row["amount"]

            if status == "reembolsado":
                refunded += row["amount"]

        return {
            "total_payments": sum(statuses.values()),
            "confirmed_payment_cents": confirmed,
            "refunded_payment_cents": refunded,
            "payments": statuses,
            "payment_methods": methods,
        }

    async def commerce_statistics(self):
        orders = await self.distribution(
            self.orders,
            "status",
            (
                "pendiente",
                "confirmado",
                "preparando",
                "enviado",
                "entregado",
                "cancelado",
            ),
        )

        publications = await self.distribution(
            self.exchanges,
            "status",
            (
                "disponible",
                "reservado",
                "intercambiado",
                "vendido",
            ),
        )

        payments = await self.payment_statistics()

        return {
            "currency": "USD",
            "simulated": True,
            "total_orders": sum(orders.values()),
            "total_publications": sum(publications.values()),
            "orders": orders,
            "publications": publications,
            **payments,
        }

    async def sustainability_statistics(self):
        completed_exchanges = await self.exchanges.count_documents(
            {"status": "intercambiado"}
        )

        delivered_orders = await self.orders.count_documents(
            {"status": "entregado"}
        )

        cursor = await self.orders.aggregate([
            {"$match": {"status": "entregado"}},
            {"$unwind": "$items"},
            {"$count": "total"},
        ])

        rows = await cursor.to_list(length=1)
        delivered_items = rows[0]["total"] if rows else 0

        cursor = await self.exchanges.aggregate([
            {"$match": {"status": "intercambiado"}},
            {"$project": {"garment": "$clothing_id"}},
            {
                "$unionWith": {
                    "coll": "orders",
                    "pipeline": [
                        {"$match": {"status": "entregado"}},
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
            {"$match": {"garment": {"$nin": [None, ""]}}},
            {"$group": {"_id": "$garment"}},
            {"$count": "total"},
        ], allowDiskUse=True)

        rows = await cursor.to_list(length=1)
        distinct = rows[0]["total"] if rows else 0

        return {
            "completed_exchanges": completed_exchanges,
            "delivered_orders": delivered_orders,
            "delivered_items": delivered_items,
            "distinct_circulated_garments": distinct,
            "methodology": (
                "completed_exchanges_and_delivered_order_items"
            ),
        }
