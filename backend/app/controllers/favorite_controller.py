"""Controlador HTTP de favoritos de StylenPL."""

import logging

from fastapi import HTTPException
from pydantic import ValidationError
from pymongo.errors import (
    DuplicateKeyError,
    OperationFailure,
    PyMongoError,
)

from backend.app.services.favorite_service import (
    FavoriteService,
)


logger = logging.getLogger(__name__)


class FavoriteController:
    """Coordina solicitudes y respuestas de favoritos."""

    VALIDATION_MESSAGES = {
        "Identificador invalido.",
        "Paginacion invalida.",
        "Consulta de favoritos invalida.",
    }

    NOT_FOUND_MESSAGES = {
        "La publicacion no existe.",
    }

    CONFLICT_MESSAGES = {
        "La publicacion no esta disponible.",
        "La prenda no esta disponible.",
    }

    def __init__(self, service=None):
        self.service = (
            service
            if service is not None
            else FavoriteService()
        )

    @staticmethod
    def http_error(status_code, code, message):
        return HTTPException(
            status_code=status_code,
            detail={
                "code": code,
                "message": message,
            },
        )

    @staticmethod
    def is_database_conflict(error):
        if isinstance(error, DuplicateKeyError):
            return True

        if isinstance(error, OperationFailure):
            return (
                error.code in {11000, 112}
                or error.has_error_label(
                    "TransientTransactionError"
                )
                or error.has_error_label(
                    "UnknownTransactionCommitResult"
                )
            )

        return False

    async def execute(self, operation):
        try:
            return await operation()

        except HTTPException:
            raise

        except ValidationError as error:
            logger.error(
                "Modelo interno de favoritos invalido."
            )

            raise self.http_error(
                500,
                "FAVORITE_INVALID_MODEL",
                "No fue posible procesar los favoritos.",
            ) from error

        except PermissionError as error:
            raise self.http_error(
                403,
                "FAVORITE_FORBIDDEN",
                "No puedes guardar tus propias publicaciones.",
            ) from error

        except ValueError as error:
            message = str(error)

            if message in self.VALIDATION_MESSAGES:
                raise self.http_error(
                    422,
                    "FAVORITE_INVALID_REQUEST",
                    message,
                ) from error

            if message in self.NOT_FOUND_MESSAGES:
                raise self.http_error(
                    404,
                    "FAVORITE_PUBLICATION_NOT_FOUND",
                    message,
                ) from error

            if message in self.CONFLICT_MESSAGES:
                raise self.http_error(
                    409,
                    "FAVORITE_PUBLICATION_UNAVAILABLE",
                    message,
                ) from error

            logger.error(
                "Valor interno de favoritos inesperado."
            )

            raise self.http_error(
                500,
                "FAVORITE_UNEXPECTED_VALUE",
                "No fue posible procesar los favoritos.",
            ) from error

        except PyMongoError as error:
            if self.is_database_conflict(error):
                raise self.http_error(
                    409,
                    "FAVORITE_DATABASE_CONFLICT",
                    "Existe un conflicto. Intenta nuevamente.",
                ) from error

            logger.error(
                "Base de datos de favoritos no disponible."
            )

            raise self.http_error(
                503,
                "FAVORITE_DATABASE_UNAVAILABLE",
                "El servicio de favoritos no esta disponible.",
            ) from error

        except RuntimeError as error:
            logger.error(
                "Estado interno de favoritos inconsistente."
            )

            raise self.http_error(
                500,
                "FAVORITE_INCONSISTENT_STATE",
                "No fue posible procesar los favoritos.",
            ) from error

        except Exception as error:
            logger.error(
                "Error inesperado en favoritos."
            )

            raise self.http_error(
                500,
                "FAVORITE_INTERNAL_ERROR",
                "Ocurrio un error al procesar los favoritos.",
            ) from error

    async def list_favorites(
        self,
        user_id,
        page=1,
        page_size=20,
    ):
        return await self.execute(
            lambda: self.service.list_favorites(
                user_id,
                page=page,
                page_size=page_size,
            )
        )

    async def get_favorite_ids(
        self,
        user_id,
        publication_ids,
    ):
        return await self.execute(
            lambda: self.service.get_favorite_ids(
                user_id,
                publication_ids,
            )
        )

    async def add_favorite(
        self,
        user_id,
        publication_id,
    ):
        return await self.execute(
            lambda: self.service.add_favorite(
                user_id,
                publication_id,
            )
        )

    async def remove_favorite(
        self,
        user_id,
        publication_id,
    ):
        return await self.execute(
            lambda: self.service.remove_favorite(
                user_id,
                publication_id,
            )
        )
