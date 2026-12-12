"""Administrative rating moderation controller."""

from fastapi import HTTPException
from pydantic import ValidationError
from pymongo.errors import OperationFailure, PyMongoError

from backend.app.services.admin_rating_service import AdminRatingService
from backend.app.services.rating_service import (
    RatingNotFoundError,
    RatingConflictError,
)


class AdminRatingController:
    def __init__(self, service=None):
        self.service = (
            service if service is not None
            else AdminRatingService()
        )

    async def execute(self, operation, **kwargs):
        try:
            return await operation(**kwargs)

        except HTTPException:
            raise

        except RatingNotFoundError as exc:
            raise HTTPException(
                status_code=404,
                detail=str(exc),
            ) from exc

        except RatingConflictError as exc:
            raise HTTPException(
                status_code=409,
                detail=str(exc),
            ) from exc

        except PermissionError as exc:
            raise HTTPException(
                status_code=403,
                detail="Administrador no autorizado.",
            ) from exc

        except ValidationError as exc:
            raise HTTPException(
                status_code=500,
                detail="Respuesta administrativa inconsistente.",
            ) from exc

        except OperationFailure as exc:
            if exc.has_error_label("UnknownTransactionCommitResult"):
                raise HTTPException(
                    status_code=503,
                    detail=(
                        "Resultado no confirmado. "
                        "Actualice el listado antes de reintentar."
                    ),
                ) from exc

            if (
                exc.code == 112
                or exc.has_error_label("TransientTransactionError")
            ):
                raise HTTPException(
                    status_code=409,
                    detail="Conflicto de concurrencia. Actualice el listado.",
                ) from exc

            raise HTTPException(
                status_code=503,
                detail="Servicio temporalmente no disponible.",
            ) from exc

        except PyMongoError as exc:
            raise HTTPException(
                status_code=503,
                detail="Servicio temporalmente no disponible.",
            ) from exc

        except ValueError as exc:
            raise HTTPException(
                status_code=400,
                detail=str(exc),
            ) from exc

        except RuntimeError as exc:
            raise HTTPException(
                status_code=500,
                detail="No fue posible completar la operacion.",
            ) from exc

    async def list_ratings(
        self,
        admin_id,
        page=1,
        page_size=20,
        status=None,
        resource_type=None,
        score=None,
    ):
        return await self.execute(
            self.service.list_ratings,
            admin_id=admin_id,
            page=page,
            page_size=page_size,
            status=status,
            resource_type=resource_type,
            score=score,
        )

    async def moderate_rating(
        self,
        admin_id,
        rating_id,
        payload,
    ):
        return await self.execute(
            self.service.moderate_rating,
            admin_id=admin_id,
            rating_id=rating_id,
            payload=payload,
        )
