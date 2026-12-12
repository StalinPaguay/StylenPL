"""HTTP controller for checkout reconciliation."""

import logging

from fastapi import HTTPException, status
from pydantic import ValidationError

from pymongo.errors import (
    DuplicateKeyError,
    OperationFailure,
    PyMongoError,
)

from backend.app.schemas.checkout_resolution import (
    CheckoutResolutionRequest,
    CheckoutResolutionResponse,
)

from backend.app.services.checkout_resolution_service import (
    CheckoutResolutionService,
)


logger = logging.getLogger(__name__)


class CheckoutResolutionController:
    """Translate reconciliation outcomes into HTTP responses."""

    VALIDATION_MESSAGES = frozenset({
        "Identificador invalido.",
        "Solicitud de resolucion invalida.",
        "Accion de resolucion invalida.",
        "Clave de idempotencia invalida.",
        "Huella de solicitud invalida.",
    })

    CONFLICT_MESSAGES = frozenset({
        "La clave pertenece a otra solicitud.",
        "La clave de compra ya fue utilizada con otros datos.",
    })

    def __init__(self, service=None):
        self.service = (
            service
            if service is not None
            else CheckoutResolutionService()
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
    def is_transaction_conflict(error):
        return (
            isinstance(error, DuplicateKeyError)
            or error.code in {11000, 112}
            or error.has_error_label(
                "TransientTransactionError"
            )
            or error.has_error_label(
                "UnknownTransactionCommitResult"
            )
        )

    async def execute(self, operation):
        try:
            return await operation()

        except HTTPException:
            raise

        except ValidationError as error:
            logger.error(
                "Invalid checkout reconciliation model."
            )

            raise self.http_error(
                status.HTTP_500_INTERNAL_SERVER_ERROR,
                "CHECKOUT_RESOLUTION_INVALID_MODEL",
                "No se pudo verificar la resolucion.",
            ) from error

        except PermissionError as error:
            raise self.http_error(
                status.HTTP_403_FORBIDDEN,
                "CHECKOUT_RESOLUTION_FORBIDDEN",
                "Operacion no autorizada.",
            ) from error

        except ValueError as error:
            message = str(error)

            if message in self.VALIDATION_MESSAGES:
                raise self.http_error(
                    status.HTTP_422_UNPROCESSABLE_ENTITY,
                    "CHECKOUT_RESOLUTION_INVALID_REQUEST",
                    message,
                ) from error

            if message in self.CONFLICT_MESSAGES:
                raise self.http_error(
                    status.HTTP_409_CONFLICT,
                    "CHECKOUT_RESOLUTION_KEY_CONFLICT",
                    message,
                ) from error

            logger.error(
                "Unexpected checkout reconciliation value error."
            )

            raise self.http_error(
                status.HTTP_500_INTERNAL_SERVER_ERROR,
                "CHECKOUT_RESOLUTION_UNEXPECTED_ERROR",
                "No se pudo verificar la operacion.",
            ) from error

        except OperationFailure as error:
            if self.is_transaction_conflict(error):
                logger.warning(
                    "Checkout reconciliation transaction conflict."
                )

                raise self.http_error(
                    status.HTTP_409_CONFLICT,
                    "CHECKOUT_RESOLUTION_TRANSACTION_CONFLICT",
                    (
                        "No se pudo confirmar la resolucion. "
                        "Conserva la misma clave e intenta nuevamente."
                    ),
                ) from error

            logger.error(
                "Checkout reconciliation database operation failed."
            )

            raise self.http_error(
                status.HTTP_500_INTERNAL_SERVER_ERROR,
                "CHECKOUT_RESOLUTION_DATABASE_ERROR",
                "No se pudo verificar la operacion.",
            ) from error

        except PyMongoError as error:
            logger.warning(
                "Checkout reconciliation database unavailable."
            )

            raise self.http_error(
                status.HTTP_503_SERVICE_UNAVAILABLE,
                "CHECKOUT_RESOLUTION_UNAVAILABLE",
                (
                    "Servicio temporalmente no disponible. "
                    "Conserva la misma clave."
                ),
            ) from error

        except RuntimeError as error:
            logger.error(
                "Checkout reconciliation consistency failure."
            )

            raise self.http_error(
                status.HTTP_500_INTERNAL_SERVER_ERROR,
                "CHECKOUT_RESOLUTION_INCONSISTENT",
                (
                    "No se pudo verificar el estado de la compra. "
                    "Conserva la misma clave."
                ),
            ) from error

        except Exception as error:
            logger.error(
                "Unexpected checkout reconciliation failure."
            )

            raise self.http_error(
                status.HTTP_500_INTERNAL_SERVER_ERROR,
                "CHECKOUT_RESOLUTION_INTERNAL_ERROR",
                (
                    "No se pudo completar la resolucion. "
                    "Conserva la misma clave."
                ),
            ) from error

    async def resolve(
        self,
        buyer_id: str,
        request: CheckoutResolutionRequest,
    ) -> CheckoutResolutionResponse:
        async def operation():
            result = await self.service.resolve(
                buyer_id,
                request,
            )

            return CheckoutResolutionResponse.model_validate(
                result
            )

        return await self.execute(operation)
