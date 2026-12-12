from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from backend.app.schemas.commerce import (
    ClothingCondition,
    CommercePublicationData,
    PublicationMode,
)


ExchangeStatus = Literal[
    "disponible",
    "reservado",
    "intercambiado",
    "vendido",
]


class ExchangeCreate(CommercePublicationData):
    clothing_id: str = Field(
        min_length=24,
        max_length=24,
        pattern=r"^[a-fA-F0-9]{24}$",
    )

    title: str = Field(
        min_length=5,
        max_length=120,
    )

    description: str = Field(
        min_length=10,
        max_length=500,
    )


class ExchangeResponse(ExchangeCreate):
    id: str
    owner_id: str
    status: ExchangeStatus
    created_at: datetime

    currency: Literal["USD"] = "USD"

    image_data: str | None = None
    image_side: str | None = None
    image_back: str | None = None
    clothing_category: str | None = None
    clothing_subcategory: str | None = None
    clothing_size: str | None = None
    clothing_color: str | None = None


class ExchangeStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal[
        "disponible",
        "reservado",
        "intercambiado",
    ]


class ExchangeUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(
        default=None,
        min_length=5,
        max_length=120,
    )

    description: str | None = Field(
        default=None,
        min_length=10,
        max_length=500,
    )

    mode: PublicationMode | None = None

    price_cents: int | None = Field(
        default=None,
        strict=True,
        ge=1,
        le=1000000,
    )

    condition: ClothingCondition | None = None
