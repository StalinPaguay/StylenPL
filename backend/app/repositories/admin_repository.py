"""Repositorio administrativo de StylenPL."""

import inspect
from datetime import datetime, timezone

from bson import ObjectId

from backend.app.database.mongodb import database


class AdminRepository:
    """Acceso administrativo a los datos de la plataforma."""

    def __init__(self):
        self.users = database["users"]
        self.clothing = database["clothing"]
        self.exchanges = database["exchanges"]
        self.requests = database["exchange_requests"]
        self.audit = database["admin_audit_logs"]

    async def list_users(self, skip=0, limit=20, filters=None):
        query = filters or {}

        projection = {
            "_id": 1,
            "name": 1,
            "email": 1,
            "role": 1,
            "is_active": 1,
            "created_at": 1,
        }

        cursor = (
            self.users.find(query, projection)
            .sort("_id", -1)
            .skip(skip)
            .limit(limit)
        )

        return await cursor.to_list(length=limit)

    async def find_user(self, user_id):
        if not ObjectId.is_valid(user_id):
            return None

        return await self.users.find_one(
            {"_id": ObjectId(user_id)},
            {
                "_id": 1,
                "name": 1,
                "email": 1,
                "role": 1,
                "is_active": 1,
                "created_at": 1,
            },
        )

    async def list_clothing(self, skip=0, limit=20, filters=None):
        query = filters or {}

        pipeline = [
            {"$match": query},
            {"$sort": {"_id": -1}},
            {"$skip": skip},
            {"$limit": limit},
            {
                "$project": {
                    "owner_id": 1,
                    "name": 1,
                    "category": 1,
                    "color": 1,
                    "size": 1,
                    "created_at": 1,
                    "has_image": {
                        "$ne": [
                            {"$ifNull": ["$image_data", ""]},
                            "",
                        ]
                    },
                }
            },
        ]

        cursor = await self.clothing.aggregate(pipeline)

        return await cursor.to_list(length=limit)

    async def list_exchanges(self, skip=0, limit=20, filters=None):
        query = filters or {}

        cursor = (
            self.exchanges.find(
                query,
                {
                    "_id": 1,
                    "owner_id": 1,
                    "clothing_id": 1,
                    "title": 1,
                    "description": 1,
                    "status": 1,
                    "mode": 1,
                    "price_cents": 1,
                    "condition": 1,
                    "currency": 1,
                    "created_at": 1,
                },
            )
            .sort("_id", -1)
            .skip(skip)
            .limit(limit)
        )

        return await cursor.to_list(length=limit)

    async def list_requests(self, skip=0, limit=20, filters=None):
        query = filters or {}

        cursor = (
            self.requests.find(query)
            .sort("_id", -1)
            .skip(skip)
            .limit(limit)
        )

        return await cursor.to_list(length=limit)

    async def list_audit_logs(self, skip=0, limit=20):
        cursor = (
            self.audit.find({})
            .sort("_id", -1)
            .skip(skip)
            .limit(limit)
        )

        return await cursor.to_list(length=limit)

    async def dashboard_statistics(self):
        return {
            "total_users": await self.users.count_documents({}),
            "active_users": await self.users.count_documents(
                {"is_active": True}
            ),
            "inactive_users": await self.users.count_documents(
                {"is_active": {"$ne": True}}
            ),
            "total_admins": await self.users.count_documents(
                {"role": "admin"}
            ),
            "total_clothing": await self.clothing.count_documents({}),
            "total_exchanges": await self.exchanges.count_documents({}),
            "available_exchanges": await self.exchanges.count_documents(
                {"status": "disponible"}
            ),
            "reserved_exchanges": await self.exchanges.count_documents(
                {"status": "reservado"}
            ),
            "completed_exchanges": await self.exchanges.count_documents(
                {"status": "intercambiado"}
            ),
            "sold_exchanges": await self.exchanges.count_documents(
                {"status": "vendido"}
            ),
            "total_requests": await self.requests.count_documents({}),
            "pending_requests": await self.requests.count_documents(
                {"status": "pendiente"}
            ),
            "accepted_requests": await self.requests.count_documents(
                {"status": "aceptada"}
            ),
            "rejected_requests": await self.requests.count_documents(
                {"status": "rechazada"}
            ),
            "cancelled_requests": await self.requests.count_documents(
                {"status": "cancelada"}
            ),
        }


    async def update_user_status(
        self,
        admin_id,
        user_id,
        is_active,
        reason,
    ):
        """Cambiar el estado de una cuenta y registrar auditoria."""

        if not ObjectId.is_valid(user_id):
            raise ValueError("Identificador de usuario no valido.")

        if not ObjectId.is_valid(admin_id):
            raise PermissionError("Administrador no autorizado.")

        if admin_id == user_id:
            raise PermissionError(
                "No puedes modificar el estado de tu propia cuenta."
            )

        reason = reason.strip()

        if not 5 <= len(reason) <= 300:
            raise ValueError("Motivo de operacion no valido.")

        client = self.users.database.client

        session = client.start_session()

        if inspect.isawaitable(session):
            session = await session

        async with session:
            transaction = session.start_transaction()

            if inspect.isawaitable(transaction):
                transaction = await transaction

            async with transaction:
                admin = await self.users.find_one(
                    {
                        "_id": ObjectId(admin_id),
                        "role": "admin",
                        "is_active": True,
                    },
                    session=session,
                )

                if admin is None:
                    raise PermissionError(
                        "Administrador no autorizado."
                    )

                user = await self.users.find_one(
                    {"_id": ObjectId(user_id)},
                    session=session,
                )

                if user is None:
                    return None

                if user.get("role", "user") != "user":
                    raise PermissionError(
                        "Las cuentas administrativas estan protegidas."
                    )

                if user.get("is_active", False) == is_active:
                    raise ValueError(
                        "La cuenta ya tiene el estado solicitado."
                    )

                result = await self.users.update_one(
                    {
                        "_id": ObjectId(user_id),
                        "role": "user",
                        "is_active": {"$ne": is_active},
                    },
                    {
                        "$set": {"is_active": is_active},
                        "$inc": {"token_version": 1},
                    },
                    session=session,
                )

                if result.modified_count != 1:
                    raise ValueError(
                        "No fue posible actualizar la cuenta."
                    )

                await self.audit.insert_one(
                    {
                        "admin_id": admin_id,
                        "action": (
                            "user_activated"
                            if is_active
                            else "user_blocked"
                        ),
                        "resource_type": "user",
                        "resource_id": user_id,
                        "reason": reason,
                        "created_at": datetime.now(timezone.utc),
                    },
                    session=session,
                )

        return True


    async def moderate_exchange(
        self,
        admin_id,
        exchange_id,
        reason,
    ):
        """Retirar una publicacion y registrar la moderacion."""

        if not ObjectId.is_valid(admin_id):
            raise PermissionError(
                "Administrador no autorizado."
            )

        if not ObjectId.is_valid(exchange_id):
            raise ValueError(
                "Identificador de publicacion no valido."
            )

        reason = reason.strip()

        if not 5 <= len(reason) <= 300:
            raise ValueError("Motivo de moderacion no valido.")

        client = self.exchanges.database.client

        session = client.start_session()

        if inspect.isawaitable(session):
            session = await session

        async with session:
            transaction = session.start_transaction()

            if inspect.isawaitable(transaction):
                transaction = await transaction

            async with transaction:
                admin = await self.users.find_one(
                    {
                        "_id": ObjectId(admin_id),
                        "role": "admin",
                        "is_active": True,
                    },
                    session=session,
                )

                if admin is None:
                    raise PermissionError(
                        "Administrador no autorizado."
                    )

                exchange = await self.exchanges.find_one(
                    {"_id": ObjectId(exchange_id)},
                    session=session,
                )

                if exchange is None:
                    return None

                if exchange["status"] != "disponible":
                    raise ValueError(
                        "Solo se pueden moderar publicaciones disponibles."
                    )

                result = await self.exchanges.delete_one(
                    {
                        "_id": ObjectId(exchange_id),
                        "status": "disponible",
                    },
                    session=session,
                )

                if result.deleted_count != 1:
                    raise ValueError(
                        "No fue posible retirar la publicacion."
                    )

                rejected = await self.requests.update_many(
                    {
                        "exchange_id": exchange_id,
                        "status": "pendiente",
                    },
                    {
                        "$set": {"status": "rechazada"}
                    },
                    session=session,
                )

                await self.audit.insert_one(
                    {
                        "admin_id": admin_id,
                        "action": "exchange_moderated",
                        "resource_type": "exchange",
                        "resource_id": exchange_id,
                        "reason": reason,
                        "resource_title": exchange["title"],
                        "owner_id": exchange["owner_id"],
                        "rejected_requests": rejected.modified_count,
                        "created_at": datetime.now(timezone.utc),
                    },
                    session=session,
                )

        return True

    async def require_active_admin(self, admin_id, session=None):
        if not ObjectId.is_valid(admin_id):
            raise PermissionError("Administrador no autorizado.")

        admin = await self.users.find_one(
            {
                "_id": ObjectId(admin_id),
                "role": "admin",
                "is_active": True,
            },
            {"_id": 1},
            session=session,
        )

        if admin is None:
            raise PermissionError("Administrador no autorizado.")

    async def record_rating_moderation(
        self,
        admin_id,
        rating_id,
        previous_status,
        new_status,
        reason,
        session,
    ):
        if session is None or not session.in_transaction:
            raise RuntimeError("La auditoria requiere una transaccion.")

        await self.audit.insert_one(
            {
                "admin_id": admin_id,
                "action": (
                    "rating_hidden"
                    if new_status == "oculta"
                    else "rating_restored"
                ),
                "resource_type": "rating",
                "resource_id": rating_id,
                "previous_status": previous_status,
                "new_status": new_status,
                "reason": reason,
                "created_at": datetime.now(timezone.utc),
            },
            session=session,
        )
