"""Esquemas del Marketplace comercial de StylenPL."""

from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    model_validator,
)

from backend.app.schemas.commerce import (
    ClothingCondition,
    PublicationMode,
)

from backend.app.schemas.exchange import ExchangeResponse


MarketplaceCategory = Literal[
    "camiseta",
    "pantalon",
    "vestido",
    "chaqueta",
    "calzado",
    "accesorio",
    "otro",
]

MarketplaceSort = Literal[
    "recientes",
    "antiguos",
    "precio_asc",
    "precio_desc",
]


class MarketplaceFilters(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    search: str | None = Field(
        default=None,
        max_length=100,
    )

    mode: PublicationMode | None = None

    category: MarketplaceCategory | None = None

    size: str | None = Field(
        default=None,
        max_length=40,
    )

    color: str | None = Field(
        default=None,
        max_length=60,
    )

    condition: ClothingCondition | None = None

    min_price_cents: int | None = Field(
        default=None,
        ge=0,
        le=1000000,
    )

    max_price_cents: int | None = Field(
        default=None,
        ge=0,
        le=1000000,
    )

    sort: MarketplaceSort = "recientes"

    page: int = Field(
        default=1,
        ge=1,
        le=10000,
    )

    page_size: int = Field(
        default=20,
        ge=1,
        le=50,
    )

    @model_validator(mode="after")
    def validate_price_range(self):
        if (
            self.min_price_cents is not None
            and self.max_price_cents is not None
            and self.min_price_cents > self.max_price_cents
        ):
            raise ValueError(
                "El precio minimo no puede superar al maximo"
            )

        if self.mode == "intercambio" and (
            self.min_price_cents is not None
            or self.max_price_cents is not None
            or self.sort in {"precio_asc", "precio_desc"}
        ):
            raise ValueError(
                "Los filtros de precio requieren prendas en venta"
            )

        return self


class MarketplaceResponse(BaseModel):
    items: list[ExchangeResponse]

    total: int = Field(ge=0)

    page: int = Field(ge=1)

    page_size: int = Field(
        ge=1,
        le=50,
    )

    total_pages: int = Field(ge=0)

    has_next: bool

    has_previous: bool

    currency: Literal["USD"] = "USD"


class MarketplaceOptionsResponse(BaseModel):
    categories: list[MarketplaceCategory]

    modes: list[PublicationMode]

    conditions: list[ClothingCondition]

    sizes: list[str]

    colors: list[str]

    sort_options: list[MarketplaceSort]

    currency: Literal["USD"] = "USD"
