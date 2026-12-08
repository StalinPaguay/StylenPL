"""Logica de negocio del Marketplace de StylenPL."""

from math import ceil

from backend.app.repositories.marketplace_repository import (
    MarketplaceRepository,
)

from backend.app.schemas.marketplace import (
    MarketplaceFilters,
    MarketplaceResponse,
    MarketplaceOptionsResponse,
)

from backend.app.schemas.exchange import ExchangeResponse
from backend.app.services.exchange_service import ExchangeService


class MarketplaceService:

    def __init__(self, repository=None):
        self.repository = (
            repository
            if repository is not None
            else MarketplaceRepository()
        )

    @staticmethod
    def serialize_publication(document):
        clothing = document.get("clothing")

        result = ExchangeService.serialize(
            document,
            clothing,
        )

        return ExchangeResponse(**result)

    async def search(
        self,
        filters: MarketplaceFilters,
    ) -> MarketplaceResponse:

        result = await self.repository.search(
            filters
        )

        items = [
            self.serialize_publication(document)
            for document in result["items"]
        ]

        total = result["total"]

        total_pages = (
            ceil(total / filters.page_size)
            if total else 0
        )

        return MarketplaceResponse(
            items=items,
            total=total,
            page=filters.page,
            page_size=filters.page_size,
            total_pages=total_pages,
            has_next=filters.page < total_pages,
            has_previous=(
                filters.page > 1 and total_pages > 0
            ),
            currency="USD",
        )

    async def get_filter_options(
        self,
    ) -> MarketplaceOptionsResponse:

        options = await self.repository.get_filter_options()

        return MarketplaceOptionsResponse(
            categories=[
                "camiseta",
                "pantalon",
                "vestido",
                "chaqueta",
                "calzado",
                "accesorio",
                "otro",
            ],
            modes=[
                "venta",
                "intercambio",
                "ambos",
            ],
            conditions=[
                "nuevo",
                "como_nuevo",
                "muy_bueno",
                "bueno",
                "aceptable",
            ],
            sizes=options.get("sizes", []),
            colors=options.get("colors", []),
            sort_options=[
                "recientes",
                "antiguos",
                "precio_asc",
                "precio_desc",
            ],
            currency="USD",
        )
