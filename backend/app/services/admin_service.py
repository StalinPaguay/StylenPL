"""Servicio administrativo de StylenPL."""

import re

from backend.app.repositories.admin_repository import AdminRepository
from backend.app.schemas.admin import (
    AdminUserResponse,
    AdminActionResponse,
    AdminUserStatusUpdate,
    AdminDashboardResponse,
    AdminClothingResponse,
    AdminExchangeResponse,
    AdminExchangeModeration,
    AdminExchangeRequestResponse,
    AdminAuditResponse,
)


class AdminService:
    """Logica de negocio del modulo administrativo."""

    def __init__(self, repository=None):
        self.repository = repository or AdminRepository()

    @staticmethod
    def serialize(document):
        data = dict(document)
        data["id"] = str(data.pop("_id"))
        return data

    @staticmethod
    def validate_pagination(skip, limit):
        if skip < 0:
            raise ValueError("La pagina no puede ser negativa.")

        if not 1 <= limit <= 100:
            raise ValueError("El limite debe estar entre 1 y 100.")

    @staticmethod
    def validate_filter(value, allowed):
        if value is not None and value not in allowed:
            raise ValueError("Filtro no valido.")

    async def dashboard(self):
        data = await self.repository.dashboard_statistics()
        return AdminDashboardResponse(**data)

    async def list_users(
        self,
        skip=0,
        limit=20,
        search=None,
        role=None,
        is_active=None,
    ):
        self.validate_pagination(skip, limit)
        self.validate_filter(role, ("user", "admin"))

        filters = {}

        if search:
            search = search.strip()

            if len(search) > 100:
                raise ValueError("Busqueda demasiado extensa.")

            if search:
                pattern = re.escape(search)

                filters["$or"] = [
                    {"name": {"$regex": pattern, "$options": "i"}},
                    {"email": {"$regex": pattern, "$options": "i"}},
                ]

        if role is not None:
            filters["role"] = role

        if is_active is not None:
            filters["is_active"] = is_active

        documents = await self.repository.list_users(
            skip=skip,
            limit=limit,
            filters=filters,
        )

        return [
            AdminUserResponse(**self.serialize(document))
            for document in documents
        ]

    async def get_user(self, user_id):
        document = await self.repository.find_user(user_id)

        if document is None:
            return None

        return AdminUserResponse(**self.serialize(document))

    async def list_clothing(
        self,
        skip=0,
        limit=20,
        category=None,
    ):
        self.validate_pagination(skip, limit)

        self.validate_filter(
            category,
            (
                "camiseta",
                "pantalon",
                "vestido",
                "chaqueta",
                "calzado",
                "accesorio",
                "otro",
            ),
        )

        filters = {}

        if category is not None:
            filters["category"] = category

        documents = await self.repository.list_clothing(
            skip=skip,
            limit=limit,
            filters=filters,
        )

        return [
            AdminClothingResponse(**self.serialize(document))
            for document in documents
        ]

    async def list_exchanges(
        self,
        skip=0,
        limit=20,
        status=None,
    ):
        self.validate_pagination(skip, limit)

        self.validate_filter(
            status,
            ("disponible", "reservado", "intercambiado", "vendido"),
        )

        filters = {}

        if status is not None:
            filters["status"] = status

        documents = await self.repository.list_exchanges(
            skip=skip,
            limit=limit,
            filters=filters,
        )

        return [
            AdminExchangeResponse(**self.serialize(document))
            for document in documents
        ]

    async def list_requests(
        self,
        skip=0,
        limit=20,
        status=None,
    ):
        self.validate_pagination(skip, limit)

        self.validate_filter(
            status,
            (
                "pendiente",
                "aceptada",
                "rechazada",
                "cancelada",
            ),
        )

        filters = {}

        if status is not None:
            filters["status"] = status

        documents = await self.repository.list_requests(
            skip=skip,
            limit=limit,
            filters=filters,
        )

        return [
            AdminExchangeRequestResponse(
                **self.serialize(document)
            )
            for document in documents
        ]

    async def list_audit_logs(self, skip=0, limit=20):
        self.validate_pagination(skip, limit)

        documents = await self.repository.list_audit_logs(
            skip=skip,
            limit=limit,
        )

        return [
            AdminAuditResponse(**self.serialize(document))
            for document in documents
        ]


    async def update_user_status(
        self,
        admin_id: str,
        user_id: str,
        data: AdminUserStatusUpdate,
    ):
        """Gestionar el estado de una cuenta de usuario."""

        if admin_id == user_id:
            raise PermissionError(
                "No puedes modificar el estado de tu propia cuenta."
            )

        reason = data.reason.strip()

        if not 5 <= len(reason) <= 300:
            raise ValueError(
                "El motivo debe contener entre 5 y 300 caracteres."
            )

        updated = await self.repository.update_user_status(
            admin_id=admin_id,
            user_id=user_id,
            is_active=data.is_active,
            reason=reason,
        )

        if updated is None:
            return None

        if not updated:
            raise ValueError(
                "No fue posible actualizar el estado de la cuenta."
            )

        message = (
            "Usuario reactivado correctamente."
            if data.is_active
            else "Usuario bloqueado correctamente."
        )

        return AdminActionResponse(
            success=True,
            message=message,
        )


    async def moderate_exchange(
        self,
        admin_id: str,
        exchange_id: str,
        data: AdminExchangeModeration,
    ):
        """Gestionar la moderacion administrativa de publicaciones."""

        reason = data.reason.strip()

        if not 5 <= len(reason) <= 300:
            raise ValueError(
                "El motivo debe contener entre 5 y 300 caracteres."
            )

        moderated = await self.repository.moderate_exchange(
            admin_id=admin_id,
            exchange_id=exchange_id,
            reason=reason,
        )

        if moderated is None:
            return None

        if not moderated:
            raise ValueError(
                "No fue posible moderar la publicacion."
            )

        return AdminActionResponse(
            success=True,
            message=(
                "Publicaci\u00f3n retirada correctamente. "
                "Las solicitudes pendientes fueron rechazadas "
                "y la prenda original se ha conservado."
            ),
        )
