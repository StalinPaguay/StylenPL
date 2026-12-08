"""Rutas publicas del Marketplace de StylenPL."""

from typing import Annotated

from fastapi import APIRouter, Query

from backend.app.controllers.marketplace_controller import (
    MarketplaceController,
)

from backend.app.schemas.marketplace import (
    MarketplaceFilters,
    MarketplaceResponse,
    MarketplaceOptionsResponse,
)


router = APIRouter(
    prefix="/marketplace",
    tags=["Marketplace"],
)

controller = MarketplaceController()


@router.get(
    "/",
    response_model=MarketplaceResponse,
    summary="Buscar publicaciones comerciales",
)
async def search_marketplace(
    filters: Annotated[MarketplaceFilters, Query()],
):
    return await controller.search(filters)


@router.get(
    "/options",
    response_model=MarketplaceOptionsResponse,
    summary="Consultar opciones de filtrado",
)
async def get_marketplace_options():
    return await controller.get_filter_options()
