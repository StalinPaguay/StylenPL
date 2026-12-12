from typing import Annotated

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Path,
    status,
)

from bson import ObjectId

from backend.app.core.dependencies import require_standard_user

from backend.app.controllers.checkout_controller import (
    CheckoutController,
)
from backend.app.schemas.commerce import (
    CheckoutCreate,
    CheckoutResponse,
)

from backend.app.controllers.checkout_resolution_controller import (
    CheckoutResolutionController,
)
from backend.app.schemas.checkout_resolution import (
    CheckoutResolutionRequest,
    CheckoutResolutionResponse,
)


router = APIRouter(
    prefix="/checkout",
    tags=["Compras simuladas"],
)

controller = CheckoutController()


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


@router.post(
    "/",
    response_model=CheckoutResponse,
    status_code=status.HTTP_200_OK,
    summary="Procesar una compra simulada",
    description=(
        "Registra pedidos y pagos exclusivamente "
        "simulados. Los reintentos con la misma "
        "clave de idempotencia recuperan la "
        "operacion existente cuando corresponda."
    ),
    responses={
        401: {"description": "Sesion invalida"},
        403: {"description": "Operacion no autorizada"},
        409: {"description": "Conflicto comercial"},
        422: {"description": "Solicitud invalida"},
        500: {"description": "Error interno"},
        503: {"description": "Servicio no disponible"},
    },
)
async def checkout(
    data: CheckoutCreate,
    current_user=Depends(require_standard_user),
):
    buyer_id = authenticated_user_id(
        current_user
    )

    return await controller.checkout(
        buyer_id,
        data,
    )




@router.post(
    "/resolve",
    response_model=CheckoutResolutionResponse,
    status_code=200,
    summary="Resolver una operacion de compra",
    responses={
        409: {
            "description": "Conflicto de resolucion comercial"
        },
        503: {
            "description": "Servicio temporalmente no disponible"
        },
    },
)
async def resolve_checkout(
    data: CheckoutResolutionRequest,
    current_user = Depends(require_standard_user),
) -> CheckoutResolutionResponse:
    """Resolve a checkout belonging to the authenticated user."""

    buyer_id = authenticated_user_id(current_user)

    controller = CheckoutResolutionController()

    return await controller.resolve(
        buyer_id,
        data,
    )

@router.get(
    "/{checkout_id}",
    response_model=CheckoutResponse,
    summary="Consultar una compra propia",
    description=(
        "Recupera los pedidos y pagos simulados "
        "asociados a una compra del usuario autenticado."
    ),
    responses={
        401: {"description": "Sesion invalida"},
        403: {"description": "Operacion no autorizada"},
        404: {"description": "Compra no encontrada"},
        422: {"description": "Identificador invalido"},
        500: {"description": "Error interno"},
        503: {"description": "Servicio no disponible"},
    },
)
async def get_checkout(
    checkout_id: Annotated[
        str,
        Path(pattern=r"^[a-fA-F0-9]{24}$"),
    ],
    current_user=Depends(require_standard_user),
):
    buyer_id = authenticated_user_id(
        current_user
    )

    return await controller.get_checkout(
        buyer_id,
        checkout_id,
    )
