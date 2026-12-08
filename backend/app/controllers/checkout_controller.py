import logging

from fastapi import HTTPException, status
from pydantic import ValidationError
from pymongo.errors import (
    OperationFailure,
    PyMongoError,
)

from backend.app.services.checkout_service import (
    CheckoutService,
)
from backend.app.schemas.commerce import (
    CheckoutCreate,
    CheckoutResponse,
)


logger = logging.getLogger(__name__)


class CheckoutController:
    """HTTP boundary for simulated purchases."""

    CONFLICT_MESSAGES = frozenset({
        "La clave de compra ya fue utilizada con otros datos.",
        "El carrito fue modificado. Actualiza las prendas seleccionadas.",
        "Una prenda ya no esta disponible.",
        "El precio de una prenda cambio. Actualiza el carrito.",
        "El total de compra cambio.",
        "Una prenda cambio de disponibilidad.",
        "El carrito cambio durante la compra.",
        "No se pudo confirmar la compra. Reintenta con la misma clave.",
    })

    def __init__(self, service=None):
        self.service = (
            service or CheckoutService()
        )

    async def execute(self, operation):
        try:
            return await operation()

        except HTTPException:
            raise

        except ValidationError as error:
            logger.error(
                "Invalid internal checkout response"
            )

            raise HTTPException(
                status_code=(
                    status.HTTP_500_INTERNAL_SERVER_ERROR
                ),
                detail=(
                    "No se pudo procesar "
                    "la informacion comercial."
                ),
            ) from error

        except PermissionError as error:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    "No tienes permiso para "
                    "realizar esta operacion."
                ),
            ) from error

        except ValueError as error:
            if str(error) == 'La operacion de compra fue anulada.':
                raise HTTPException(
                    status_code=409,
                    detail={
                        "code": "CHECKOUT_CANCELLED",
                        "message": (
                            "La operacion de compra fue anulada. "
                            "Consulta su resolucion antes de continuar."
                        ),
                    },
                ) from error

            if str(error) == 'La clave de compra ya fue utilizada con otros datos.':
                raise HTTPException(
                    status_code=409,
                    detail={
                        "code": "CHECKOUT_KEY_CONFLICT",
                        "message": (
                            "La clave pertenece a otra solicitud. "
                            "Conserva los datos de la operacion original."
                        ),
                    },
                ) from error

            message = str(error)

            if message == "Identificador invalido.":
                code = (
                    status.HTTP_422_UNPROCESSABLE_ENTITY
                )

                detail = message

            elif message == (
                "No puedes comprar tus propias prendas."
            ):
                code = status.HTTP_403_FORBIDDEN
                detail = message

            elif message in self.CONFLICT_MESSAGES:
                code = status.HTTP_409_CONFLICT
                detail = message

            else:
                logger.error(
                    "Unexpected checkout validation failure"
                )

                code = (
                    status.HTTP_500_INTERNAL_SERVER_ERROR
                )

                detail = (
                    "No se pudo procesar la compra."
                )

            raise HTTPException(
                status_code=code,
                detail=detail,
            ) from error

        except OperationFailure as error:
            if (
                error.code in (11000, 112)
                or error.has_error_label(
                    "TransientTransactionError"
                )
                or error.has_error_label(
                    "UnknownTransactionCommitResult"
                )
            ):
                raise HTTPException(
                    status_code=(
                        status.HTTP_409_CONFLICT
                    ),
                    detail=(
                        "No se pudo confirmar la operacion. "
                        "Reintenta con la misma clave."
                    ),
                ) from error

            logger.error(
                "Checkout database operation failed"
            )

            raise HTTPException(
                status_code=(
                    status.HTTP_500_INTERNAL_SERVER_ERROR
                ),
                detail=(
                    "No se pudo completar "
                    "la operacion comercial."
                ),
            ) from error

        except PyMongoError as error:
            logger.error(
                "Checkout database unavailable"
            )

            raise HTTPException(
                status_code=(
                    status.HTTP_503_SERVICE_UNAVAILABLE
                ),
                detail=(
                    "Servicio comercial temporalmente "
                    "no disponible. Si estabas comprando, "
                    "reintenta con la misma clave."
                ),
            ) from error

        except RuntimeError as error:
            logger.error(
                "Checkout integrity failure"
            )

            raise HTTPException(
                status_code=(
                    status.HTTP_500_INTERNAL_SERVER_ERROR
                ),
                detail=(
                    "No se pudo recuperar "
                    "la informacion comercial."
                ),
            ) from error

    async def checkout(
        self,
        buyer_id: str,
        data: CheckoutCreate,
    ) -> CheckoutResponse:
        async def operation():
            return await self.service.checkout(
                buyer_id,
                data,
            )

        return await self.execute(operation)

    async def get_checkout(
        self,
        buyer_id: str,
        checkout_id: str,
    ) -> CheckoutResponse:
        async def operation():
            result = await self.service.get_checkout(
                buyer_id,
                checkout_id,
            )

            if result is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Compra no encontrada.",
                )

            return result

        return await self.execute(operation)
