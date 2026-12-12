"""Esquemas del modulo administrativo de StylenPL."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from backend.app.schemas.user import UserRole
from backend.app.schemas.commerce import (
    PublicationMode,
    ClothingCondition,
)


class AdminUserResponse(BaseModel):
    """Informacion segura de una cuenta."""

    id: str
    name: str
    email: str
    role: UserRole
    is_active: bool
    created_at: datetime | None = None


class AdminUserStatusUpdate(BaseModel):
    """Activacion o bloqueo administrativo de cuentas."""

    model_config = ConfigDict(extra="forbid")

    is_active: bool
    reason: str = Field(min_length=5, max_length=300)


class AdminDashboardResponse(BaseModel):
    """Indicadores globales de la plataforma."""

    total_users: int = Field(ge=0)
    active_users: int = Field(ge=0)
    inactive_users: int = Field(ge=0)
    total_admins: int = Field(ge=0)
    total_clothing: int = Field(ge=0)
    total_exchanges: int = Field(ge=0)
    available_exchanges: int = Field(ge=0)
    reserved_exchanges: int = Field(ge=0)
    completed_exchanges: int = Field(ge=0)
    sold_exchanges: int = Field(ge=0)
    total_requests: int = Field(ge=0)
    pending_requests: int = Field(ge=0)
    accepted_requests: int = Field(ge=0)
    rejected_requests: int = Field(ge=0)
    cancelled_requests: int = Field(ge=0)


class AdminClothingResponse(BaseModel):
    """Resumen administrativo de una prenda."""

    id: str
    owner_id: str
    name: str
    category: str
    color: str
    size: str
    has_image: bool = False
    created_at: datetime


class AdminExchangeResponse(BaseModel):
    """Resumen administrativo de una publicacion."""

    id: str
    owner_id: str
    clothing_id: str
    title: str
    description: str
    status: Literal[
        "disponible",
        "reservado",
        "intercambiado",
        "vendido",
    ]
    mode: PublicationMode = "intercambio"
    price_cents: int | None = Field(
        default=None,
        ge=1,
        le=1000000,
    )
    condition: ClothingCondition = "bueno"
    currency: Literal["USD"] = "USD"
    created_at: datetime


class AdminExchangeModeration(BaseModel):
    """Solicitud de moderacion de una publicacion."""

    model_config = ConfigDict(extra="forbid")

    reason: str = Field(min_length=5, max_length=300)


class AdminExchangeRequestResponse(BaseModel):
    """Resumen administrativo de una solicitud."""

    id: str
    exchange_id: str
    requester_id: str
    owner_id: str
    status: Literal[
        "pendiente",
        "aceptada",
        "rechazada",
        "cancelada",
    ]
    created_at: datetime


class AdminAuditResponse(BaseModel):
    """Registro de una operacion administrativa."""

    id: str
    admin_id: str
    action: str
    resource_type: str
    resource_id: str
    reason: str | None = None
    created_at: datetime


class AdminActionResponse(BaseModel):
    """Resultado de una operacion administrativa."""

    success: bool
    message: str
