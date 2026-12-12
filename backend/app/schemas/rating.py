"""Rating and reputation domain schemas."""

from datetime import datetime, timezone
from enum import Enum
from typing import Annotated

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)


ObjectIdString = Annotated[
    str,
    StringConstraints(
        min_length=24,
        max_length=24,
        pattern=r"^[a-f0-9]{24}$",
    ),
]

RatingScore = Annotated[
    int,
    Field(strict=True, ge=1, le=5),
]

NonNegativeInteger = Annotated[
    int,
    Field(strict=True, ge=0),
]


class RatingResourceType(str, Enum):
    ORDER = "order"
    EXCHANGE = "exchange"


class RatingStatus(str, Enum):
    PUBLISHED = "publicada"
    HIDDEN = "oculta"


class RatingParticipantRole(str, Enum):
    BUYER = "comprador"
    SELLER = "vendedor"
    EXCHANGE_OWNER = "propietario"
    EXCHANGE_REQUESTER = "solicitante"


class RatingBase(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )


class RatingCreate(RatingBase):
    resource_type: RatingResourceType
    resource_id: ObjectIdString
    score: RatingScore
    comment: str = Field(default="", max_length=500)

    @field_validator("comment")
    @classmethod
    def normalize_comment(cls, value):
        value = value.strip()

        if any(
            ord(char) < 32
            and char not in "\n\t"
            for char in value
        ):
            raise ValueError("Comentario invalido")

        return value


class RatingResponse(RatingBase):
    id: ObjectIdString
    author_id: ObjectIdString
    recipient_id: ObjectIdString
    resource_type: RatingResourceType
    resource_id: ObjectIdString
    author_role: RatingParticipantRole
    score: RatingScore
    comment: str = Field(max_length=500)
    status: RatingStatus
    created_at: datetime

    @field_validator("created_at")
    @classmethod
    def normalize_date(cls, value):
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)

        return value.astimezone(timezone.utc)

    @model_validator(mode="after")
    def validate_participants(self):
        if self.author_id == self.recipient_id:
            raise ValueError("No se permite autocalificacion")

        valid_roles = {
            RatingResourceType.ORDER: {
                RatingParticipantRole.BUYER,
                RatingParticipantRole.SELLER,
            },
            RatingResourceType.EXCHANGE: {
                RatingParticipantRole.EXCHANGE_OWNER,
                RatingParticipantRole.EXCHANGE_REQUESTER,
            },
        }

        if self.author_role not in valid_roles[self.resource_type]:
            raise ValueError("Rol de participante inconsistente")

        return self


class PublicRatingResponse(RatingBase):
    id: ObjectIdString
    score: RatingScore
    comment: str = Field(max_length=500)
    resource_type: RatingResourceType
    created_at: datetime


class RatingDistribution(RatingBase):
    one: NonNegativeInteger = 0
    two: NonNegativeInteger = 0
    three: NonNegativeInteger = 0
    four: NonNegativeInteger = 0
    five: NonNegativeInteger = 0

    @property
    def total(self):
        return (
            self.one
            + self.two
            + self.three
            + self.four
            + self.five
        )

    @property
    def weighted_sum(self):
        return (
            self.one
            + self.two * 2
            + self.three * 3
            + self.four * 4
            + self.five * 5
        )


class ReputationResponse(RatingBase):
    user_id: ObjectIdString
    total_ratings: NonNegativeInteger
    average_score: float | None = Field(
        default=None,
        ge=1,
        le=5,
    )
    distribution: RatingDistribution

    @model_validator(mode="after")
    def validate_reputation(self):
        if self.total_ratings != self.distribution.total:
            raise ValueError("Distribucion inconsistente")

        if self.total_ratings == 0:
            if self.average_score is not None:
                raise ValueError("Promedio sin calificaciones")

            return self

        expected = round(
            self.distribution.weighted_sum
            / self.total_ratings,
            2,
        )

        if self.average_score is None:
            raise ValueError("Promedio requerido")

        if abs(self.average_score - expected) > 0.000001:
            raise ValueError("Promedio inconsistente")

        return self


class RatingPageResponse(RatingBase):
    items: list[RatingResponse]
    total: NonNegativeInteger
    page: int = Field(ge=1, le=10000)
    page_size: int = Field(ge=1, le=50)
    total_pages: NonNegativeInteger
    has_next: bool
    has_previous: bool

    @model_validator(mode="after")
    def validate_pagination(self):
        expected = (
            self.total + self.page_size - 1
        ) // self.page_size

        if self.total_pages != expected:
            raise ValueError("Total de paginas inconsistente")

        if len(self.items) > self.page_size:
            raise ValueError("Limite de pagina excedido")

        if len(self.items) > self.total:
            raise ValueError("Cantidad de resultados inconsistente")

        ids = {item.id for item in self.items}

        if len(ids) != len(self.items):
            raise ValueError("Calificaciones duplicadas")

        if self.has_next != (self.page < self.total_pages):
            raise ValueError("Pagina siguiente inconsistente")

        if self.has_previous != (self.page > 1):
            raise ValueError("Pagina anterior inconsistente")

        return self


class PublicRatingPageResponse(RatingPageResponse):
    items: list[PublicRatingResponse]


class RatingEligibilityResponse(RatingBase):
    resource_type: RatingResourceType
    resource_id: ObjectIdString
    eligible: bool
    already_rated: bool
    recipient_id: ObjectIdString | None = None
    reason: str = Field(default="", max_length=300)

    @model_validator(mode="after")
    def validate_eligibility(self):
        if self.eligible and self.already_rated:
            raise ValueError("Elegibilidad inconsistente")

        if self.eligible and self.recipient_id is None:
            raise ValueError("Destinatario requerido")

        if not self.eligible and not self.reason:
            raise ValueError("Motivo requerido")

        return self


class RatingModerationUpdate(RatingBase):
    status: RatingStatus
    reason: str = Field(min_length=5, max_length=300)
