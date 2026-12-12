"""REST endpoints for ratings and reputation."""

from typing import Annotated

from fastapi import (
    APIRouter,
    Depends,
    Path,
    Query,
    status,
)

from backend.app.core.dependencies import require_standard_user

from backend.app.controllers.rating_controller import (
    RatingController,
)

from backend.app.schemas.rating import (
    RatingCreate,
    RatingResponse,
    RatingPageResponse,
    PublicRatingPageResponse,
    RatingEligibilityResponse,
    RatingResourceType,
    ReputationResponse,
)


router = APIRouter(
    prefix="/ratings",
    tags=["Ratings and reputation"],
)

controller = RatingController()

StandardUser = Annotated[
    str,
    Depends(require_standard_user),
]

ResourceId = Annotated[
    str,
    Path(
        min_length=24,
        max_length=24,
        pattern=r"^[a-f0-9]{24}$",
    ),
]

PageNumber = Annotated[
    int,
    Query(ge=1, le=10000),
]

PageSize = Annotated[
    int,
    Query(ge=1, le=50),
]


@router.post(
    "/",
    response_model=RatingResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar una calificacion verificada",
    responses={
        403: {"description": "Usuario no autorizado"},
        404: {"description": "Operacion no encontrada"},
        409: {"description": "Operacion no calificable"},
        503: {"description": "Servicio no disponible"},
    },
)
async def create_rating(
    payload: RatingCreate,
    current_user: StandardUser,
):
    return await controller.create_rating(
        current_user,
        payload,
    )


@router.get(
    "/eligibility/{resource_type}/{resource_id}",
    response_model=RatingEligibilityResponse,
    summary="Consultar elegibilidad de una operacion",
)
async def get_eligibility(
    resource_type: RatingResourceType,
    resource_id: ResourceId,
    current_user: StandardUser,
):
    return await controller.get_eligibility(
        current_user,
        resource_type.value,
        resource_id,
    )


@router.get(
    "/received",
    response_model=RatingPageResponse,
    summary="Consultar mis calificaciones recibidas",
)
async def list_received(
    current_user: StandardUser,
    page: PageNumber = 1,
    page_size: PageSize = 20,
):
    return await controller.list_received(
        current_user,
        page,
        page_size,
    )


@router.get(
    "/sent",
    response_model=RatingPageResponse,
    summary="Consultar mis calificaciones enviadas",
)
async def list_sent(
    current_user: StandardUser,
    page: PageNumber = 1,
    page_size: PageSize = 20,
):
    return await controller.list_sent(
        current_user,
        page,
        page_size,
    )


@router.get(
    "/public/{user_id}",
    response_model=PublicRatingPageResponse,
    summary="Consultar calificaciones publicadas",
)
async def list_public(
    user_id: ResourceId,
    page: PageNumber = 1,
    page_size: PageSize = 20,
):
    return await controller.list_public(
        user_id,
        page,
        page_size,
    )


@router.get(
    "/reputation/{user_id}",
    response_model=ReputationResponse,
    summary="Consultar reputacion de un usuario",
)
async def get_reputation(
    user_id: ResourceId,
):
    return await controller.get_reputation(
        user_id,
    )
