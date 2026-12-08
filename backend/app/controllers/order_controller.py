import logging

from fastapi import HTTPException, status
from pydantic import ValidationError
from pymongo.errors import (
    OperationFailure,
    PyMongoError,
)

from backend.app.services.order_service import (
    OrderService,
)
from backend.app.schemas.commerce import (
    OrderResponse,
    OrderHistoryResponse,
    PaymentResponse,
    OrderStatusUpdate,
)


logger = logging.getLogger(__name__)


class OrderController:
    """HTTP boundary for purchases and sales."""

    VALIDATION_MESSAGES = frozenset({
        "Identificador invalido.",
        "Pagina invalida.",
        "Tamano de pagina invalido.",
        "Estado de pedido invalido.",
        "Estado comercial no permitido.",
    })

    CONFLICT_MESSAGES = frozenset({
        "El pago no esta confirmado.",
        "El pedido debe estar enviado.",
        "Transicion de pedido no permitida.",
        "El pedido cambio durante la operacion. Actualiza la informacion.",
        "No se pudo confirmar el cambio. Consulta el pedido e intenta nuevamente.",
    })

    def __init__(self, service=None):
        self.service = service or OrderService()

    async def execute(self, operation):
        try:
            return await operation()

        except HTTPException:
            raise

        except ValidationError as error:
            logger.error(
                "Invalid internal order response"
            )

            raise HTTPException(
                status_code=500,
                detail=(
                    "No se pudo procesar "
                    "la informacion del pedido."
                ),
            ) from error

        except PermissionError as error:
            raise HTTPException(
                status_code=403,
                detail=(
                    "No tienes permiso para "
                    "realizar esta operacion."
                ),
            ) from error

        except ValueError as error:
            message = str(error)

            if message in self.VALIDATION_MESSAGES:
                code = 422
                detail = message

            elif message in self.CONFLICT_MESSAGES:
                code = 409
                detail = message

            else:
                logger.error(
                    "Unexpected order validation failure"
                )

                code = 500
                detail = (
                    "No se pudo procesar el pedido."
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
                    status_code=409,
                    detail=(
                        "No se pudo confirmar el cambio. "
                        "Actualiza el pedido e intenta nuevamente."
                    ),
                ) from error

            logger.error(
                "Order database operation failed"
            )

            raise HTTPException(
                status_code=500,
                detail=(
                    "No se pudo completar "
                    "la operacion comercial."
                ),
            ) from error

        except PyMongoError as error:
            logger.error(
                "Order database unavailable"
            )

            raise HTTPException(
                status_code=503,
                detail=(
                    "Servicio comercial temporalmente "
                    "no disponible."
                ),
            ) from error

        except RuntimeError as error:
            logger.error(
                "Order integrity failure"
            )

            raise HTTPException(
                status_code=500,
                detail=(
                    "No se pudo recuperar "
                    "la informacion comercial."
                ),
            ) from error

    @staticmethod
    def require_result(result):
        if result is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Pedido no encontrado.",
            )

        return result

    async def list_purchases(
        self,
        user_id: str,
        page: int = 1,
        page_size: int = 20,
        status_filter: str | None = None,
    ) -> OrderHistoryResponse:
        async def operation():
            return await self.service.list_purchases(
                user_id,
                page=page,
                page_size=page_size,
                status=status_filter,
            )

        return await self.execute(operation)

    async def list_sales(
        self,
        user_id: str,
        page: int = 1,
        page_size: int = 20,
        status_filter: str | None = None,
    ) -> OrderHistoryResponse:
        async def operation():
            return await self.service.list_sales(
                user_id,
                page=page,
                page_size=page_size,
                status=status_filter,
            )

        return await self.execute(operation)

    async def get_order(
        self,
        user_id: str,
        order_id: str,
    ) -> OrderResponse:
        async def operation():
            result = await self.service.get_order(
                user_id,
                order_id,
            )

            return self.require_result(result)

        return await self.execute(operation)

    async def get_receipt(
        self,
        user_id: str,
        order_id: str,
    ) -> PaymentResponse:
        async def operation():
            result = await self.service.get_receipt(
                user_id,
                order_id,
            )

            return self.require_result(result)

        return await self.execute(operation)

    async def update_status(
        self,
        user_id: str,
        order_id: str,
        data: OrderStatusUpdate,
    ) -> OrderResponse:
        async def operation():
            result = await self.service.update_status(
                user_id,
                order_id,
                data.status,
            )

            return self.require_result(result)

        return await self.execute(operation)
