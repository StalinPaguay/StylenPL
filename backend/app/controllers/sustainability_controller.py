"""Controller for personal sustainability indicators."""

import logging

from fastapi import HTTPException
from pydantic import ValidationError
from pymongo.errors import PyMongoError

from backend.app.services.sustainability_service import (
    SustainabilityService,
)


logger = logging.getLogger(__name__)


class SustainabilityController:
    def __init__(self, service=None):
        self.service = (
            SustainabilityService()
            if service is None
            else service
        )

    async def get_statistics(self, user_id):
        try:
            return await self.service.get_statistics(user_id)

        except HTTPException:
            raise

        except PermissionError as exc:
            raise HTTPException(
                status_code=403,
                detail="Acceso no autorizado.",
            ) from exc

        except ValidationError as exc:
            logger.exception("Invalid sustainability response")

            raise HTTPException(
                status_code=500,
                detail="Indicadores inconsistentes.",
            ) from exc

        except ValueError as exc:
            raise HTTPException(
                status_code=400,
                detail="Solicitud invalida.",
            ) from exc

        except PyMongoError as exc:
            logger.exception("Sustainability database error")

            raise HTTPException(
                status_code=503,
                detail="Estadisticas temporalmente no disponibles.",
            ) from exc

        except RuntimeError as exc:
            logger.exception("Sustainability service error")

            raise HTTPException(
                status_code=500,
                detail="No se pudieron calcular los indicadores.",
            ) from exc
