from typing import Annotated

from bson import ObjectId

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Path,
    Query,
    status,
)

from backend.app.core.dependencies import require_standard_user

from backend.app.controllers.order_controller import (
    OrderController,
)
from backend.app.schemas.commerce import (
    OrderStatus,
    OrderStatusUpdate,
    OrderResponse,
    OrderHistoryResponse,
    PaymentResponse,
)


router = APIRouter(
    prefix="/orders",
    tags=["Compras y ventas"],
    responses={
        401: {"description": "Sesion invalida"},
        403: {"description": "Operacion no autorizada"},
        422: {"description": "Solicitud invalida"},
        500: {"description": "Error interno"},
        503: {"description": "Servicio no disponible"},
    },
)

controller = OrderController()

OrderId = Annotated[
    str,
    Path(pattern=r"^[a-fA-F0-9]{24}$"),
]

PageNumber = Annotated[
    int,
    Query(ge=1, le=10000),
]

PageSize = Annotated[
    int,
    Query(ge=1, le=50),
]

StatusFilter = Annotated[
    OrderStatus | None,
    Query(alias="status"),
]


def authenticated_user_id(current_user):
    if isinstance(current_user, str):
        user_id = current_user
    elif isinstance(current_user, dict):
        user_id = current_user.get("id")
    else:
        user_id = getattr(
            current_user,
            "id",
            None,
        )

    if (
        user_id is None
        or not ObjectId.is_valid(str(user_id))
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sesion de usuario invalida.",
        )

    return str(ObjectId(str(user_id)))


@router.get(
    "/purchases",
    response_model=OrderHistoryResponse,
    summary="Consultar mis compras",
    description=(
        "Devuelve el historial paginado de compras "
        "del usuario autenticado."
    ),
)
async def list_purchases(
    page: PageNumber = 1,
    page_size: PageSize = 20,
    status_filter: StatusFilter = None,
    current_user=Depends(require_standard_user),
):
    user_id = authenticated_user_id(
        current_user
    )

    return await controller.list_purchases(
        user_id,
        page=page,
        page_size=page_size,
        status_filter=status_filter,
    )


@router.get(
    "/sales",
    response_model=OrderHistoryResponse,
    summary="Consultar mis ventas",
    description=(
        "Devuelve el historial paginado de ventas "
        "del usuario autenticado."
    ),
)
async def list_sales(
    page: PageNumber = 1,
    page_size: PageSize = 20,
    status_filter: StatusFilter = None,
    current_user=Depends(require_standard_user),
):
    user_id = authenticated_user_id(
        current_user
    )

    return await controller.list_sales(
        user_id,
        page=page,
        page_size=page_size,
        status_filter=status_filter,
    )


@router.get(
    "/{order_id}",
    response_model=OrderResponse,
    summary="Consultar un pedido asociado",
    description=(
        "Disponible exclusivamente para el "
        "comprador o vendedor del pedido."
    ),
    responses={
        404: {"description": "Pedido no encontrado"},
    },
)
async def get_order(
    order_id: OrderId,
    current_user=Depends(require_standard_user),
):
    user_id = authenticated_user_id(
        current_user
    )

    return await controller.get_order(
        user_id,
        order_id,
    )


@router.get(
    "/{order_id}/receipt",
    response_model=PaymentResponse,
    summary="Consultar comprobante simulado",
    description=(
        "Devuelve el registro de pago simulado "
        "asociado al pedido. No constituye "
        "un comprobante fiscal ni bancario."
    ),
    responses={
        404: {"description": "Pedido no encontrado"},
    },
)
async def get_receipt(
    order_id: OrderId,
    current_user=Depends(require_standard_user),
):
    user_id = authenticated_user_id(
        current_user
    )

    return await controller.get_receipt(
        user_id,
        order_id,
    )


@router.patch(
    "/{order_id}/status",
    response_model=OrderResponse,
    summary="Actualizar estado del pedido",
    description=(
        "El vendedor puede registrar la preparacion "
        "y el envio. El comprador puede confirmar "
        "la recepcion del pedido."
    ),
    responses={
        404: {"description": "Pedido no encontrado"},
        409: {"description": "Conflicto comercial"},
    },
)
async def update_status(
    order_id: OrderId,
    data: OrderStatusUpdate,
    current_user=Depends(require_standard_user),
):
    user_id = authenticated_user_id(
        current_user
    )

    return await controller.update_status(
        user_id,
        order_id,
        data,
    )
