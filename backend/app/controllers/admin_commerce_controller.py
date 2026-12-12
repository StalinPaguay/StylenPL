"""Administrative commerce controller."""

import logging

from fastapi import HTTPException
from pydantic import ValidationError
from pymongo.errors import PyMongoError

from backend.app.services.admin_commerce_service import (
    AdminCommerceService,
)

logger = logging.getLogger(__name__)


class AdminCommerceController:
    """Translate commercial service results into HTTP responses."""

    def __init__(self, service=None):
        self.service = (
            service
            if service is not None
            else AdminCommerceService()
        )

    async def execute(self, operation, *args, **kwargs):
        try:
            return await operation(*args, **kwargs)

        except HTTPException:
            raise

        except PermissionError as error:
            raise HTTPException(
                status_code=403,
                detail="Acceso administrativo denegado.",
            ) from error

        except ValidationError as error:
            logger.error("Invalid administrative commerce data.")

            raise HTTPException(
                status_code=500,
                detail="Datos comerciales inconsistentes.",
            ) from error

        except ValueError as error:
            raise HTTPException(
                status_code=400,
                detail="Consulta comercial invalida.",
            ) from error

        except PyMongoError as error:
            logger.error("Administrative commerce database error.")

            raise HTTPException(
                status_code=503,
                detail="Servicio comercial temporalmente no disponible.",
            ) from error

        except RuntimeError as error:
            logger.error("Administrative commerce integrity error.")

            raise HTTPException(
                status_code=500,
                detail="No se pudo procesar la consulta comercial.",
            ) from error

    async def list_orders(
        self,
        admin_id,
        page=1,
        page_size=20,
        status=None,
        payment_status=None,
    ):
        return await self.execute(
            self.service.list_orders,
            admin_id,
            page=page,
            page_size=page_size,
            status=status,
            payment_status=payment_status,
        )

    async def list_payments(
        self,
        admin_id,
        page=1,
        page_size=20,
        status=None,
        method=None,
    ):
        return await self.execute(
            self.service.list_payments,
            admin_id,
            page=page,
            page_size=page_size,
            status=status,
            method=method,
        )

    async def get_commerce_statistics(self, admin_id):
        return await self.execute(
            self.service.get_commerce_statistics,
            admin_id,
        )

    async def get_sustainability_statistics(self, admin_id):
        return await self.execute(
            self.service.get_sustainability_statistics,
            admin_id,
        )
