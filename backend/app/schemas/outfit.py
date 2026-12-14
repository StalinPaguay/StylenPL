"""Esquemas del armario virtual y conjuntos personales."""

from datetime import datetime, date
from typing import Literal, Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator


ClothingId = Annotated[
    str,
    StringConstraints(pattern=r"^[0-9a-f]{24}$")
]

Occasion = Literal[
    "casual",
    "formal",
    "deportivo",
    "universidad",
    "trabajo",
    "fiesta",
    "diario",
    "otro",
]


class OutfitCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str = Field(min_length=2, max_length=100)
    clothing_ids: list[ClothingId] = Field(min_length=2, max_length=10)
    occasion: Occasion = "casual"
    description: str = Field(default="", max_length=500)
    favorite: bool = False
    planned_date: date | None = None

    @field_validator("clothing_ids")
    @classmethod
    def validate_unique_clothes(cls, values):
        if len(values) != len(set(values)):
            raise ValueError("No se pueden repetir prendas en un conjunto")
        return values


class OutfitResponse(OutfitCreate):
    id: str
    owner_id: str
    created_at: datetime
    updated_at: datetime
    missing_clothing_ids: list[str] = Field(default_factory=list)
