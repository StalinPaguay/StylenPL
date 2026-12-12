"""HTTP controller for ratings and reputation."""

import logging

from fastapi import HTTPException, status
from pydantic import ValidationError
from pymongo.errors import (
    DuplicateKeyError,
    OperationFailure,
    PyMongoError,
)

from backend.app.schemas.rating import RatingCreate

from backend.app.services.rating_service import (
    RatingService,
    RatingNotFoundError,
    RatingConflictError,
)


logger = logging.getLogger(__name__)


class RatingController:
    """Translate rating business operations into HTTP responses."""

    def __init__(self, service=None):
        self.service = (
            service
            if service is not None
            else RatingService()
        )

    async def execute(self, operation, *args, **kwargs):
        try:
            return await operation(*args, **kwargs)

        except HTTPException:
            raise

        except RatingNotFoundError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=str(exc),
            ) from exc

        except RatingConflictError as exc:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=str(exc),
            ) from exc

        except PermissionError as exc:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="No tienes permiso para esta operacion.",
            ) from exc

        except ValidationError as exc:
            logger.error(
                "Rating data contract validation failed."
            )

            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="No fue posible procesar las calificaciones.",
            ) from exc

        except DuplicateKeyError as exc:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="La operacion ya fue calificada.",
            ) from exc

        except OperationFailure as exc:
            if (
                exc.code == 112
                or exc.has_error_label(
                    "TransientTransactionError"
                )
            ):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "La operacion cambio simultaneamente. "
                        "Actualiza la informacion antes de continuar."
                    ),
                ) from exc

            if exc.has_error_label(
                "UnknownTransactionCommitResult"
            ):
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail=(
                        "No se pudo confirmar el resultado. "
                        "Consulta la elegibilidad antes de reintentar."
                    ),
                ) from exc

            logger.error(
                "Rating database operation failed."
            )

            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Servicio de calificaciones no disponible.",
            ) from exc

        except PyMongoError as exc:
            logger.error(
                "Rating persistence unavailable."
            )

            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Servicio de calificaciones no disponible.",
            ) from exc

        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Los datos de la operacion no son validos.",
            ) from exc

        except RuntimeError as exc:
            logger.error(
                "Rating service consistency failure."
            )

            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="No fue posible completar la operacion.",
            ) from exc

    async def create_rating(
        self,
        user_id: str,
        payload: RatingCreate,
    ):
        return await self.execute(
            self.service.create_rating,
            user_id,
            payload,
        )

    async def get_eligibility(
        self,
        user_id: str,
        resource_type: str,
        resource_id: str,
    ):
        return await self.execute(
            self.service.get_eligibility,
            user_id,
            resource_type,
            resource_id,
        )

    async def list_received(
        self,
        user_id: str,
        page: int = 1,
        page_size: int = 20,
    ):
        return await self.execute(
            self.service.list_received,
            user_id,
            page,
            page_size,
        )

    async def list_sent(
        self,
        user_id: str,
        page: int = 1,
        page_size: int = 20,
    ):
        return await self.execute(
            self.service.list_sent,
            user_id,
            page,
            page_size,
        )

    async def list_public(
        self,
        user_id: str,
        page: int = 1,
        page_size: int = 20,
    ):
        return await self.execute(
            self.service.list_public,
            user_id,
            page,
            page_size,
        )

    async def get_reputation(
        self,
        user_id: str,
    ):
        return await self.execute(
            self.service.get_reputation,
            user_id,
        )
