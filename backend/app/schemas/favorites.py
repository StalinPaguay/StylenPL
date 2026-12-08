"""Contratos de favoritos de StylenPL."""

from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

from backend.app.schemas.commerce import FavoriteResponse


PublicationId = Annotated[
    str,
    StringConstraints(
        strict=True,
        pattern=r"^[a-fA-F0-9]{24}$",
    ),
]


class FavoriteHistoryResponse(BaseModel):
    """Respuesta paginada de favoritos."""

    model_config = ConfigDict(extra="forbid")

    items: list[FavoriteResponse] = Field(
        max_length=100,
    )

    total: int = Field(
        ge=0,
        strict=True,
    )

    page: int = Field(
        ge=1,
        le=10000,
        strict=True,
    )

    page_size: int = Field(
        ge=1,
        le=100,
        strict=True,
    )

    total_pages: int = Field(
        ge=0,
        strict=True,
    )

    has_next: bool = Field(strict=True)
    has_previous: bool = Field(strict=True)

    @model_validator(mode="after")
    def validate_pagination(self):
        expected_pages = (
            self.total + self.page_size - 1
        ) // self.page_size

        if self.total_pages != expected_pages:
            raise ValueError(
                "Total de paginas inconsistente."
            )

        if len(self.items) > self.page_size:
            raise ValueError(
                "Cantidad de favoritos inconsistente."
            )

        if self.has_next != (
            self.page < self.total_pages
        ):
            raise ValueError(
                "Indicador de pagina siguiente invalido."
            )

        if self.has_previous != (self.page > 1):
            raise ValueError(
                "Indicador de pagina anterior invalido."
            )

        publication_ids = [
            item.publication_id.lower()
            for item in self.items
        ]

        if len(publication_ids) != len(
            set(publication_ids)
        ):
            raise ValueError(
                "Publicaciones favoritas duplicadas."
            )

        favorite_ids = [
            item.id.lower()
            for item in self.items
        ]

        if len(favorite_ids) != len(
            set(favorite_ids)
        ):
            raise ValueError(
                "Registros favoritos duplicados."
            )

        return self


class FavoriteIdsRequest(BaseModel):
    """Consulta limitada de favoritos por lote."""

    model_config = ConfigDict(extra="forbid")

    publication_ids: list[PublicationId] = Field(
        max_length=100,
    )

    @field_validator("publication_ids")
    @classmethod
    def normalize_publication_ids(cls, values):
        return sorted({
            value.lower()
            for value in values
        })


class FavoriteIdsResponse(BaseModel):
    """Identificadores favoritos del usuario."""

    model_config = ConfigDict(extra="forbid")

    publication_ids: list[PublicationId] = Field(
        max_length=100,
    )

    @field_validator("publication_ids")
    @classmethod
    def validate_publication_ids(cls, values):
        normalized = [
            value.lower()
            for value in values
        ]

        if len(normalized) != len(set(normalized)):
            raise ValueError(
                "Identificadores favoritos duplicados."
            )

        return sorted(normalized)


class FavoriteRemoveResponse(BaseModel):
    """Confirmacion de eliminacion idempotente."""

    model_config = ConfigDict(extra="forbid")

    publication_id: PublicationId
    favorite: Literal[False]

    @field_validator("publication_id")
    @classmethod
    def normalize_publication_id(cls, value):
        return value.lower()

    @field_validator("favorite", mode="before")
    @classmethod
    def validate_removed_state(cls, value):
        if value is not False:
            raise ValueError(
                "Estado de eliminacion invalido."
            )

        return value
