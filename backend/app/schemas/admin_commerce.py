"""Read-only administrative commerce contracts."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from backend.app.schemas.commerce import (
    OrderResponse,
    OrderHistoryResponse,
    OrderStatus,
    PaymentResponse,
    PaymentStatus,
    PaymentMethod,
)


class AdminCommerceQuery(BaseModel):
    model_config = ConfigDict(extra="forbid")

    page: int = Field(default=1, ge=1, le=10000)
    page_size: int = Field(default=20, ge=1, le=50)


class AdminOrderQuery(AdminCommerceQuery):
    status: OrderStatus | None = None
    payment_status: PaymentStatus | None = None


class AdminPaymentQuery(AdminCommerceQuery):
    status: PaymentStatus | None = None
    method: PaymentMethod | None = None


class AdminOrderPage(OrderHistoryResponse):
    model_config = ConfigDict(extra="forbid")

    @model_validator(mode="after")
    def validate_pagination(self):
        expected = (
            self.total + self.page_size - 1
        ) // self.page_size

        if self.total_pages != expected:
            raise ValueError("Paginacion inconsistente.")

        if len(self.items) > self.page_size:
            raise ValueError("Limite de pagina excedido.")

        if self.has_next != (self.page < expected):
            raise ValueError("Pagina siguiente inconsistente.")

        if self.has_previous != (self.page > 1):
            raise ValueError("Pagina anterior inconsistente.")

        if len({item.id for item in self.items}) != len(self.items):
            raise ValueError("Pedidos duplicados.")

        return self


class AdminPaymentPage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[PaymentResponse]
    total: int = Field(ge=0)
    page: int = Field(ge=1, le=10000)
    page_size: int = Field(ge=1, le=50)
    total_pages: int = Field(ge=0)
    has_next: bool
    has_previous: bool

    @model_validator(mode="after")
    def validate_pagination(self):
        expected = (
            self.total + self.page_size - 1
        ) // self.page_size

        if self.total_pages != expected:
            raise ValueError("Paginacion inconsistente.")

        if len(self.items) > self.page_size:
            raise ValueError("Limite de pagina excedido.")

        if self.has_next != (self.page < expected):
            raise ValueError("Pagina siguiente inconsistente.")

        if self.has_previous != (self.page > 1):
            raise ValueError("Pagina anterior inconsistente.")

        if len({item.id for item in self.items}) != len(self.items):
            raise ValueError("Pagos duplicados.")

        return self


class AdminOrderDistribution(BaseModel):
    model_config = ConfigDict(extra="forbid")

    pendiente: int = Field(ge=0)
    confirmado: int = Field(ge=0)
    preparando: int = Field(ge=0)
    enviado: int = Field(ge=0)
    entregado: int = Field(ge=0)
    cancelado: int = Field(ge=0)


class AdminPaymentDistribution(BaseModel):
    model_config = ConfigDict(extra="forbid")

    pendiente: int = Field(ge=0)
    confirmado: int = Field(ge=0)
    rechazado: int = Field(ge=0)
    reembolsado: int = Field(ge=0)


class AdminPaymentMethodDistribution(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tarjeta_simulada: int = Field(ge=0)
    transferencia_simulada: int = Field(ge=0)
    efectivo_simulado: int = Field(ge=0)


class AdminPublicationDistribution(BaseModel):
    model_config = ConfigDict(extra="forbid")

    disponible: int = Field(ge=0)
    reservado: int = Field(ge=0)
    intercambiado: int = Field(ge=0)
    vendido: int = Field(ge=0)


class AdminCommerceStatistics(BaseModel):
    model_config = ConfigDict(extra="forbid")

    currency: Literal["USD"] = "USD"
    simulated: Literal[True] = True

    total_orders: int = Field(ge=0)
    total_payments: int = Field(ge=0)
    total_publications: int = Field(ge=0)

    confirmed_payment_cents: int = Field(ge=0)
    refunded_payment_cents: int = Field(ge=0)

    orders: AdminOrderDistribution
    payments: AdminPaymentDistribution
    payment_methods: AdminPaymentMethodDistribution
    publications: AdminPublicationDistribution

    @model_validator(mode="after")
    def validate_totals(self):
        if sum(self.orders.model_dump().values()) != self.total_orders:
            raise ValueError("Total de pedidos inconsistente.")

        if sum(self.payments.model_dump().values()) != self.total_payments:
            raise ValueError("Total de pagos inconsistente.")

        if sum(self.payment_methods.model_dump().values()) != self.total_payments:
            raise ValueError("Metodos de pago inconsistentes.")

        if sum(self.publications.model_dump().values()) != self.total_publications:
            raise ValueError("Total de publicaciones inconsistente.")

        return self


class AdminSustainabilityStatistics(BaseModel):
    model_config = ConfigDict(extra="forbid")

    completed_exchanges: int = Field(ge=0)
    delivered_orders: int = Field(ge=0)
    delivered_items: int = Field(ge=0)

    distinct_circulated_garments: int = Field(ge=0)

    methodology: Literal[
        "completed_exchanges_and_delivered_order_items"
    ] = "completed_exchanges_and_delivered_order_items"
