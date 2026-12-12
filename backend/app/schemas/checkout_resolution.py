"""Contracts for safe checkout reconciliation."""

from datetime import datetime
from enum import Enum
from typing import Annotated

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    model_validator,
)

from backend.app.schemas.commerce import (
    CheckoutCreate,
    CheckoutResponse,
)


IdempotencyKey = Annotated[
    str,
    Field(
        min_length=16,
        max_length=100,
        pattern=r"^[a-zA-Z0-9_-]+$",
    ),
]

RequestFingerprint = Annotated[
    str,
    Field(
        min_length=64,
        max_length=64,
        pattern=r"^[a-f0-9]{64}$",
    ),
]


class CheckoutResolutionStatus(str, Enum):
    """Authoritative checkout resolution states."""

    CONFIRMED = "confirmado"
    UNRESOLVED = "no_resuelto"
    CANCELLED = "anulado"


class CheckoutResolutionAction(str, Enum):
    """Explicit reconciliation operations."""

    CONSULT = "consultar"
    CANCEL = "anular"


class CheckoutResolutionRequest(BaseModel):
    """Original checkout payload and requested action."""

    model_config = ConfigDict(extra="forbid")

    checkout: CheckoutCreate

    action: CheckoutResolutionAction = (
        CheckoutResolutionAction.CONSULT
    )


class CheckoutCancellationRecord(BaseModel):
    """Durable server-side cancellation marker."""

    model_config = ConfigDict(extra="forbid")

    buyer_id: Annotated[
        str,
        Field(pattern=r"^[a-f0-9]{24}$"),
    ]

    idempotency_key: IdempotencyKey

    request_fingerprint: RequestFingerprint

    cancelled_at: datetime

    @model_validator(mode="after")
    def validate_timestamp(self):
        if (
            self.cancelled_at.tzinfo is None
            or self.cancelled_at.utcoffset() is None
        ):
            raise ValueError(
                "La fecha de anulacion debe incluir zona horaria."
            )

        return self


class CheckoutResolutionResponse(BaseModel):
    """Verified outcome of a checkout reconciliation."""

    model_config = ConfigDict(extra="forbid")

    idempotency_key: IdempotencyKey

    request_fingerprint: RequestFingerprint

    status: CheckoutResolutionStatus

    checkout: CheckoutResponse | None = None

    cancelled_at: datetime | None = None

    @model_validator(mode="after")
    def validate_resolution(self):
        if self.status == CheckoutResolutionStatus.CONFIRMED:
            if self.checkout is None:
                raise ValueError(
                    "La compra confirmada requiere su resultado."
                )

            if self.cancelled_at is not None:
                raise ValueError(
                    "Una compra confirmada no puede estar anulada."
                )

        elif self.status == CheckoutResolutionStatus.CANCELLED:
            if self.checkout is not None:
                raise ValueError(
                    "Una operacion anulada no puede incluir pedidos."
                )

            if self.cancelled_at is None:
                raise ValueError(
                    "La anulacion requiere una fecha."
                )

        elif self.status == CheckoutResolutionStatus.UNRESOLVED:
            if (
                self.checkout is not None
                or self.cancelled_at is not None
            ):
                raise ValueError(
                    "Una operacion no resuelta no tiene resultado definitivo."
                )

        if self.cancelled_at is not None:
            if (
                self.cancelled_at.tzinfo is None
                or self.cancelled_at.utcoffset() is None
            ):
                raise ValueError(
                    "La fecha debe incluir zona horaria."
                )

        return self
