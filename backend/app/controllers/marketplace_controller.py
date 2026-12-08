"""Controlador del Marketplace comercial."""

from backend.app.schemas.marketplace import (
    MarketplaceFilters,
    MarketplaceResponse,
    MarketplaceOptionsResponse,
)

from backend.app.services.marketplace_service import (
    MarketplaceService,
)


class MarketplaceController:

    def __init__(self, service=None):
        self.service = (
            service
            if service is not None
            else MarketplaceService()
        )

    async def search(
        self,
        filters: MarketplaceFilters,
    ) -> MarketplaceResponse:
        return await self.service.search(filters)

    async def get_filter_options(
        self,
    ) -> MarketplaceOptionsResponse:
        return await self.service.get_filter_options()
