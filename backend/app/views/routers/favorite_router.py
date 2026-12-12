"""Endpoints autenticados de favoritos."""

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

from backend.app.controllers.favorite_controller import (
    FavoriteController,
)
from backend.app.schemas.commerce import (
    FavoriteCreate,
    FavoriteResponse,
)
from backend.app.schemas.favorites import (
    FavoriteHistoryResponse,
    FavoriteIdsRequest,
    FavoriteIdsResponse,
    FavoriteRemoveResponse,
)

from backend.app.core.dependencies import require_standard_user

router = APIRouter(
    prefix="/favorites",
    tags=["Favoritos"],
    responses={
        401: {"description": "No autenticado"},
        403: {"description": "Acceso prohibido"},
        404: {"description": "Publicacion inexistente"},
        409: {"description": "Conflicto comercial"},
        422: {"description": "Datos invalidos"},
        500: {"description": "Error interno"},
        503: {"description": "Servicio no disponible"},
    },
)


PublicationId = Annotated[
    str,
    Path(pattern=r"^[a-fA-F0-9]{24}$"),
]

PageNumber = Annotated[
    int,
    Query(ge=1, le=10000),
]

PageSize = Annotated[
    int,
    Query(ge=1, le=100),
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
    "/",
    response_model=FavoriteHistoryResponse,
    status_code=status.HTTP_200_OK,
)
async def list_favorites(
    current_user=Depends(require_standard_user),
    page: PageNumber = 1,
    page_size: PageSize = 20,
):
    user_id = authenticated_user_id(current_user)
    controller = FavoriteController()

    return await controller.list_favorites(
        user_id,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/ids",
    response_model=FavoriteIdsResponse,
    status_code=status.HTTP_200_OK,
)
async def get_favorite_ids(
    data: FavoriteIdsRequest,
    current_user=Depends(require_standard_user),
):
    user_id = authenticated_user_id(current_user)
    controller = FavoriteController()

    identifiers = await controller.get_favorite_ids(
        user_id,
        data.publication_ids,
    )

    return {
        "publication_ids": identifiers,
    }


@router.post(
    "/",
    response_model=FavoriteResponse,
    status_code=status.HTTP_200_OK,
)
async def add_favorite(
    data: FavoriteCreate,
    current_user=Depends(require_standard_user),
):
    user_id = authenticated_user_id(current_user)
    controller = FavoriteController()

    return await controller.add_favorite(
        user_id,
        data.publication_id,
    )


@router.delete(
    "/{publication_id}",
    response_model=FavoriteRemoveResponse,
    status_code=status.HTTP_200_OK,
)
async def remove_favorite(
    publication_id: PublicationId,
    current_user=Depends(require_standard_user),
):
    user_id = authenticated_user_id(current_user)
    controller = FavoriteController()

    return await controller.remove_favorite(
        user_id,
        publication_id,
    )
