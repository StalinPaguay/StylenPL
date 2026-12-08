"""Controlador administrativo de StylenPL."""

import logging

from fastapi import HTTPException
from pydantic import ValidationError
from pymongo.errors import OperationFailure, PyMongoError

from backend.app.services.admin_service import AdminService
from backend.app.schemas.admin import (
    AdminUserStatusUpdate,
    AdminExchangeModeration,
)


logger = logging.getLogger(__name__)


class AdminController:
    """Controlador de operaciones administrativas."""

    def __init__(self, service=None):
        self.service = service or AdminService()

    @staticmethod
    async def execute(operation, *args, **kwargs):
        try:
            return await operation(*args, **kwargs)

        except HTTPException:
            raise

        except PermissionError as error:
            raise HTTPException(
                status_code=403,
                detail=str(error),
            ) from error

        except ValidationError:
            logger.error(
                "Error interno de validacion administrativa."
            )
            raise HTTPException(
                status_code=500,
                detail="No se pudo completar la operacion administrativa.",
            ) from None
        except ValueError as error:
            raise HTTPException(
                status_code=400,
                detail=str(error),
            ) from error

        except OperationFailure as error:
            if (
                error.code == 112
                or error.has_error_label(
                    "TransientTransactionError"
                )
            ):
                raise HTTPException(
                    status_code=409,
                    detail=(
                        "Conflicto de modificaci\u00f3n. "
                        "Actualiza los datos e intenta nuevamente."
                    ),
                ) from error

            logger.error(
                "Error en operacion administrativa MongoDB: %s",
                type(error).__name__,
            )

            raise HTTPException(
                status_code=500,
                detail="Error interno del servidor.",
            ) from error

        except PyMongoError as error:
            logger.error(
                "Error de persistencia administrativa: %s",
                type(error).__name__,
            )

            raise HTTPException(
                status_code=500,
                detail="Error interno del servidor.",
            ) from error

    async def dashboard(self):
        return await self.execute(
            self.service.dashboard
        )

    async def list_users(
        self,
        skip=0,
        limit=20,
        search=None,
        role=None,
        is_active=None,
    ):
        return await self.execute(
            self.service.list_users,
            skip=skip,
            limit=limit,
            search=search,
            role=role,
            is_active=is_active,
        )

    async def get_user(self, user_id: str):
        result = await self.execute(
            self.service.get_user,
            user_id,
        )

        if result is None:
            raise HTTPException(
                status_code=404,
                detail="Usuario no encontrado.",
            )

        return result

    async def list_clothing(
        self,
        skip=0,
        limit=20,
        category=None,
    ):
        return await self.execute(
            self.service.list_clothing,
            skip=skip,
            limit=limit,
            category=category,
        )

    async def list_exchanges(
        self,
        skip=0,
        limit=20,
        status=None,
    ):
        return await self.execute(
            self.service.list_exchanges,
            skip=skip,
            limit=limit,
            status=status,
        )

    async def list_requests(
        self,
        skip=0,
        limit=20,
        status=None,
    ):
        return await self.execute(
            self.service.list_requests,
            skip=skip,
            limit=limit,
            status=status,
        )

    async def list_audit_logs(
        self,
        skip=0,
        limit=20,
    ):
        return await self.execute(
            self.service.list_audit_logs,
            skip=skip,
            limit=limit,
        )

    async def update_user_status(
        self,
        admin_id: str,
        user_id: str,
        data: AdminUserStatusUpdate,
    ):
        result = await self.execute(
            self.service.update_user_status,
            admin_id=admin_id,
            user_id=user_id,
            data=data,
        )

        if result is None:
            raise HTTPException(
                status_code=404,
                detail="Usuario no encontrado.",
            )

        return result

    async def moderate_exchange(
        self,
        admin_id: str,
        exchange_id: str,
        data: AdminExchangeModeration,
    ):
        result = await self.execute(
            self.service.moderate_exchange,
            admin_id=admin_id,
            exchange_id=exchange_id,
            data=data,
        )

        if result is None:
            raise HTTPException(
                status_code=404,
                detail="Publicaci\u00f3n no encontrada.",
            )

        return result
