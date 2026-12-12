"""Endpoints protegidos del carrito de StylenPL."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path

from backend.app.core.dependencies import require_standard_user

from backend.app.controllers.cart_controller import CartController

from backend.app.schemas.commerce import (
    CartItemCreate,
    CartResponse,
)


router = APIRouter(
    prefix="/cart",
    tags=["Carrito"],
)

controller = CartController()


def authenticated_user_id(current_user):
    if isinstance(current_user, str):
        user_id = current_user
    elif isinstance(current_user, dict):
        user_id = current_user.get("id")
    else:
        user_id = getattr(current_user, "id", None)

    if not user_id:
        raise HTTPException(
            status_code=401,
            detail="Identidad de usuario no disponible.",
        )

    return str(user_id)


@router.get(
    "/",
    response_model=CartResponse,
)
async def get_cart(
    current_user=Depends(require_standard_user),
):
    return await controller.get_cart(
        authenticated_user_id(current_user)
    )


@router.post(
    "/items",
    response_model=CartResponse,
    status_code=201,
)
async def add_cart_item(
    data: CartItemCreate,
    current_user=Depends(require_standard_user),
):
    return await controller.add_item(
        authenticated_user_id(current_user),
        data.publication_id,
    )


@router.delete(
    "/items/{publication_id}",
    response_model=CartResponse,
)
async def remove_cart_item(
    publication_id: Annotated[
        str,
        Path(pattern=r"^[a-fA-F0-9]{24}$"),
    ],
    current_user=Depends(require_standard_user),
):
    return await controller.remove_item(
        authenticated_user_id(current_user),
        publication_id,
    )


@router.delete(
    "/",
    response_model=CartResponse,
)
async def clear_cart(
    current_user=Depends(require_standard_user),
):
    return await controller.clear_cart(
        authenticated_user_id(current_user)
    )
