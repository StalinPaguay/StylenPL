"""Esquemas para las solicitudes de intercambio."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from backend.app.schemas.commerce import PublicationMode
from backend.app.schemas.exchange import ExchangeStatus


RequestStatus = Literal["pendiente", "aceptada", "rechazada", "cancelada"]


class ExchangeRequestCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    exchange_id: str = Field(
        min_length=24,
        max_length=24,
        pattern=r"^[a-fA-F0-9]{24}$",
    )
    message: str = Field(default="", max_length=500)


class ExchangeRequestResponse(ExchangeRequestCreate):
    id: str
    exchange_title: str = ""
    exchange_status: ExchangeStatus | None = None
    exchange_mode: PublicationMode | None = None
    requester_id: str
    owner_id: str
    status: RequestStatus
    created_at: datetime


class ExchangeRequestStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["aceptada", "rechazada"]
