"""Operación de persistencia de publicaciones."""

from bson import ObjectId
from pymongo.errors import DuplicateKeyError

from backend.app.database.mongodb import database


class ExchangeRepository:
    """Operación de persistencia de publicaciones."""

    def __init__(self):
        self.collection = database["exchanges"]

    async def create(self, exchange_data: dict, session=None):
        """Operación de persistencia de publicaciones."""
        try:
            result = await self.collection.insert_one(exchange_data, session=session)
        except DuplicateKeyError as exc:
            raise ValueError(
                "La prenda ya tiene una publicación activa"
            ) from exc

        return await self.collection.find_one({"_id": result.inserted_id}, session=session)

    async def find_available(self):
        """Operación de persistencia de publicaciones."""
        cursor = self.collection.find({"status": "disponible"}).sort("created_at", -1)
        return await cursor.to_list(length=100)

    async def find_by_owner(self, owner_id: str):
        """Operación de persistencia de publicaciones."""
        cursor = self.collection.find({"owner_id": owner_id})
        return await cursor.to_list(length=100)

    async def find_by_id(self, exchange_id: str, session=None):
        """Consultar una publicación, opcionalmente dentro de una transacción."""
        if not ObjectId.is_valid(exchange_id):
            return None

        return await self.collection.find_one(
            {"_id": ObjectId(exchange_id)},
            session=session,
        )
    async def delete(self, exchange_id: str, owner_id: str, session=None):
        """Operación de persistencia de publicaciones."""
        if not ObjectId.is_valid(exchange_id):
            return False

        result = await self.collection.delete_one(
            {"_id": ObjectId(exchange_id), "owner_id": owner_id, "status": "disponible"},
            session=session,
        )
        return result.deleted_count == 1

    async def update_status(self, exchange_id: str, owner_id: str, new_status: str):
        """Operación de persistencia de publicaciones."""
        if not ObjectId.is_valid(exchange_id):
            return None

        try:
            return await self.collection.find_one_and_update(
                {
                    "_id": ObjectId(exchange_id),
                    "owner_id": owner_id,
                },
                {"$set": {"status": new_status}},
                return_document=True,
            )
        except DuplicateKeyError as exc:
            raise ValueError(
                "La prenda ya tiene una publicación activa"
            ) from exc

    async def find_active_by_clothing(self, clothing_id: str, owner_id: str, session=None):
        """Operación de persistencia de publicaciones."""
        return await self.collection.find_one(
            {
                "clothing_id": clothing_id,
                "owner_id": owner_id,
                "status": {"$in": ["disponible", "reservado"]},
            },
            session=session,
        )
    async def ensure_indexes(self):
        """Operación de persistencia de publicaciones."""
        await self.collection.create_index(
            [("owner_id", 1), ("clothing_id", 1)],
            unique=True,
            partialFilterExpression={
                "status": {"$in": ["disponible", "reservado"]}
            },
            name="unique_active_exchange_per_clothing",
        )

        await self.collection.create_index(
            [("owner_id", 1), ("clothing_id", 1)],
            unique=True,
            partialFilterExpression={
                "status": {
                    "$in": [
                        "disponible",
                        "reservado",
                        "vendido",
                    ]
                }
            },
            name="unique_commercial_listing_per_clothing",
        )

        await self.collection.create_index(
            [
                ("status", 1),
                ("mode", 1),
                ("created_at", -1),
            ],
            name="marketplace_availability",
        )

        await self.collection.create_index(
            [
                ("status", 1),
                ("mode", 1),
                ("price_cents", 1),
            ],
            name="marketplace_price_filter",
        )
    async def update(self, exchange_id: str, owner_id: str, changes: dict):
        """Editar únicamente una publicación perteneciente al usuario."""
        if not ObjectId.is_valid(exchange_id):
            return None

        query = {
            "_id": ObjectId(exchange_id),
            "owner_id": owner_id,
            "status": "disponible",
        }

        if not changes:
            return await self.collection.find_one(query)

        return await self.collection.find_one_and_update(
            query,
            {"$set": changes},
            return_document=True,
        )

    async def complete_if_reserved(self, exchange_id: str, owner_id: str, session=None):
        """Finalizar una publicación solo si continúa reservada."""
        if not ObjectId.is_valid(exchange_id):
            return None

        return await self.collection.find_one_and_update(
            {
                "_id": ObjectId(exchange_id),
                "owner_id": owner_id,
                "status": "reservado",
            },
            {"$set": {"status": "intercambiado"}},
            return_document=True,
            session=session,
        )
    async def reserve_if_available(self, exchange_id: str, owner_id: str, session=None):
        """Reservar una publicación solo si continúa disponible."""
        if not ObjectId.is_valid(exchange_id):
            return None

        return await self.collection.find_one_and_update(
            {
                "_id": ObjectId(exchange_id),
                "owner_id": owner_id,
                "status": "disponible",
                "$or": [
                    {"mode": {"$exists": False}},
                    {"mode": {"$in": ["intercambio", "ambos"]}},
                ],
            },
            {"$set": {"status": "reservado"}},
            return_document=True,
            session=session,
        )

    async def touch_if_available(self, exchange_id: str, session=None):
        """Proteger una publicación disponible frente a cambios simultáneos."""
        if not ObjectId.is_valid(exchange_id):
            return None

        return await self.collection.find_one_and_update(
            {
                "_id": ObjectId(exchange_id),
                "status": "disponible",
                "$or": [
                    {"mode": {"$exists": False}},
                    {"mode": {"$in": ["intercambio", "ambos"]}},
                ],
            },
            {"$inc": {"request_version": 1}},
            return_document=True,
            session=session,
        )


    async def find_available_for_sale(
        self,
        skip=0,
        limit=20,
    ):
        if skip < 0 or not 1 <= limit <= 100:
            raise ValueError("Paginacion invalida")

        cursor = self.collection.find({
            "status": "disponible",
            "mode": {"$in": ["venta", "ambos"]},
            "price_cents": {"$gt": 0},
        }).sort("created_at", -1).skip(skip).limit(limit)

        return await cursor.to_list(length=limit)

    async def sell_if_available(
        self,
        exchange_id: str,
        buyer_id: str,
        order_id: str,
        expected_price_cents: int,
        session,
    ):
        if session is None or not session.in_transaction:
            raise ValueError(
                "La venta requiere una transaccion activa"
            )

        if not all(
            ObjectId.is_valid(value)
            for value in [
                exchange_id,
                buyer_id,
                order_id,
            ]
        ):
            return None

        if (
            type(expected_price_cents) is not int
            or expected_price_cents <= 0
        ):
            raise ValueError("Precio de compra invalido")

        return await self.collection.find_one_and_update(
            {
                "_id": ObjectId(exchange_id),
                "owner_id": {"$ne": buyer_id},
                "status": "disponible",
                "mode": {"$in": ["venta", "ambos"]},
                "price_cents": expected_price_cents,
            },
            {
                "$set": {
                    "status": "vendido",
                    "buyer_id": buyer_id,
                    "order_id": order_id,
                },
                "$inc": {
                    "commercial_version": 1,
                },
            },
            return_document=True,
            session=session,
        )

    async def update_commercial_if_current(
        self,
        exchange_id: str,
        owner_id: str,
        changes: dict,
        expected_version: int,
        session=None,
    ):
        if not ObjectId.is_valid(exchange_id):
            return None

        allowed_fields = {
            "title",
            "description",
            "mode",
            "price_cents",
            "condition",
        }

        if set(changes) - allowed_fields:
            raise ValueError(
                "Campos de actualizacion no permitidos"
            )

        query = {
            "_id": ObjectId(exchange_id),
            "owner_id": owner_id,
            "status": "disponible",
        }

        if expected_version == 0:
            query["$or"] = [
                {"commercial_version": 0},
                {"commercial_version": {"$exists": False}},
            ]
        else:
            query["commercial_version"] = expected_version

        if not changes:
            return await self.collection.find_one(
                query,
                session=session,
            )

        return await self.collection.find_one_and_update(
            query,
            {
                "$set": changes,
                "$inc": {"commercial_version": 1},
            },
            return_document=True,
            session=session,
        )


    async def find_sold_by_clothing(
        self,
        clothing_id: str,
        owner_id: str,
        session=None,
    ):
        return await self.collection.find_one(
            {
                "clothing_id": clothing_id,
                "owner_id": owner_id,
                "status": "vendido",
            },
            session=session,
        )


    async def find_linked_publication(
        self,
        clothing_id: str,
        owner_id: str,
        session=None,
    ):
        return await self.collection.find_one(
            {
                "clothing_id": clothing_id,
                "owner_id": owner_id,
                "status": {
                    "$in": [
                        "disponible",
                        "reservado",
                        "vendido",
                        "intercambiado",
                    ]
                },
            },
            session=session,
        )
