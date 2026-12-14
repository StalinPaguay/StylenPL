"""Rutas protegidas del armario virtual."""

from fastapi import APIRouter, Depends, Response

from backend.app.core.dependencies import require_standard_user
from backend.app.controllers.outfit_controller import OutfitController
from backend.app.schemas.outfit import OutfitCreate, OutfitResponse


router = APIRouter(prefix="/outfits", tags=["Armario virtual"])


@router.get("/", response_model=list[OutfitResponse])
async def list_outfits(owner_id: str = Depends(require_standard_user)):
    return await OutfitController().list_by_owner(owner_id)


@router.post("/", response_model=OutfitResponse, status_code=201)
async def create_outfit(
    data: OutfitCreate,
    owner_id: str = Depends(require_standard_user),
):
    return await OutfitController().create(owner_id, data)


@router.get("/{outfit_id}", response_model=OutfitResponse)
async def get_outfit(
    outfit_id: str,
    owner_id: str = Depends(require_standard_user),
):
    return await OutfitController().get_by_id(outfit_id, owner_id)


@router.put("/{outfit_id}", response_model=OutfitResponse)
async def update_outfit(
    outfit_id: str,
    data: OutfitCreate,
    owner_id: str = Depends(require_standard_user),
):
    return await OutfitController().update(outfit_id, owner_id, data)


@router.patch("/{outfit_id}/favorite", response_model=OutfitResponse)
async def toggle_favorite(
    outfit_id: str,
    owner_id: str = Depends(require_standard_user),
):
    return await OutfitController().toggle_favorite(outfit_id, owner_id)


@router.delete("/{outfit_id}", status_code=204)
async def delete_outfit(
    outfit_id: str,
    owner_id: str = Depends(require_standard_user),
):
    await OutfitController().delete(outfit_id, owner_id)
    return Response(status_code=204)
