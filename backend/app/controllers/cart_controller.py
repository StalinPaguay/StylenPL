"""Controlador comercial del carrito."""

import logging

from fastapi import HTTPException
from pydantic import ValidationError
from pymongo.errors import OperationFailure, PyMongoError

from backend.app.services.cart_service import CartService


logger = logging.getLogger(__name__)


class CartController:

    def __init__(self, service=None):
        self.service = service or CartService()

    async def execute(self, operation, *args):
        try:
            return await operation(*args)

        except HTTPException:
            raise

        except ValidationError as error:
            logger.error(
                "Respuesta interna invalida del carrito."
            )

            raise HTTPException(
                status_code=500,
                detail="No se pudo procesar el carrito.",
            ) from error

        except ValueError as error:
            message = str(error)

            if message == "Identificador invalido.":
                status_code = 422

            elif message == "La publicacion no existe.":
                status_code = 404

            elif message == "No puedes comprar tus propias prendas.":
                status_code = 403

            else:
                status_code = 409

            raise HTTPException(
                status_code=status_code,
                detail=message,
            ) from error

        except OperationFailure as error:
            if (
                error.code in {11000, 112}
                or error.has_error_label(
                    "TransientTransactionError"
                )
            ):
                raise HTTPException(
                    status_code=409,
                    detail=(
                        "El carrito fue modificado "
                        "simultaneamente. Intenta nuevamente."
                    ),
                ) from error

            logger.error(
                "Error de operacion MongoDB en carrito."
            )

            raise HTTPException(
                status_code=500,
                detail="No se pudo procesar el carrito.",
            ) from error

        except PyMongoError as error:
            logger.error(
                "Error de almacenamiento del carrito."
            )

            raise HTTPException(
                status_code=500,
                detail="No se pudo procesar el carrito.",
            ) from error

    async def get_cart(self, user_id):
        return await self.execute(
            self.service.get_cart,
            user_id,
        )

    async def add_item(self, user_id, publication_id):
        return await self.execute(
            self.service.add_item,
            user_id,
            publication_id,
        )

    async def remove_item(self, user_id, publication_id):
        return await self.execute(
            self.service.remove_item,
            user_id,
            publication_id,
        )

    async def clear_cart(self, user_id):
        return await self.execute(
            self.service.clear_cart,
            user_id,
        )
