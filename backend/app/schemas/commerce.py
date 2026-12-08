from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


PublicationMode = Literal[
    "venta",
    "intercambio",
    "ambos",
]

ClothingCondition = Literal[
    "nuevo",
    "como_nuevo",
    "muy_bueno",
    "bueno",
    "aceptable",
]

PaymentMethod = Literal[
    "tarjeta_simulada",
    "transferencia_simulada",
    "efectivo_simulado",
]

PaymentStatus = Literal[
    "pendiente",
    "confirmado",
    "rechazado",
    "reembolsado",
]

OrderStatus = Literal[
    "pendiente",
    "confirmado",
    "preparando",
    "enviado",
    "entregado",
    "cancelado",
]


class CommercePublicationData(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mode: PublicationMode = "intercambio"

    price_cents: int | None = Field(
        default=None,
        strict=True,
        ge=1,
        le=1000000,
    )

    condition: ClothingCondition = "bueno"

    @model_validator(mode="after")
    def validate_price(self):
        if self.mode in {"venta", "ambos"}:
            if self.price_cents is None:
                raise ValueError(
                    "Las publicaciones de venta requieren un precio"
                )

        if self.mode == "intercambio":
            if self.price_cents is not None:
                raise ValueError(
                    "Los intercambios no deben tener precio"
                )

        return self


class CartItemCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    publication_id: str = Field(
        pattern=r"^[a-fA-F0-9]{24}$"
    )


class CartItemResponse(BaseModel):
    publication_id: str
    clothing_id: str | None = None
    seller_id: str | None = None
    title: str
    price_cents: int | None = Field(default=None, ge=1, le=1000000)
    available: bool
    image_data: str | None = None


class CartResponse(BaseModel):
    items: list[CartItemResponse]
    subtotal_cents: int = Field(ge=0)
    currency: Literal["USD"] = "USD"


class CheckoutItemCreate(BaseModel):
    model_config = ConfigDict(
        extra="forbid"
    )

    publication_id: str = Field(
        pattern=r"^[a-fA-F0-9]{24}$"
    )

    expected_price_cents: int = Field(
        strict=True,
        ge=1,
        le=1000000,
    )


class CheckoutCreate(BaseModel):
    model_config = ConfigDict(
        extra="forbid"
    )

    payment_method: PaymentMethod

    idempotency_key: str = Field(
        min_length=16,
        max_length=100,
        pattern=r"^[a-zA-Z0-9_-]+$",
    )

    items: list[CheckoutItemCreate] = Field(
        min_length=1,
        max_length=50,
    )

    expected_total_cents: int = Field(
        strict=True,
        ge=1,
        le=50000000,
    )

    @model_validator(mode="after")
    def validate_checkout(self):
        identifiers = [
            item.publication_id.lower()
            for item in self.items
        ]

        if len(identifiers) != len(set(identifiers)):
            raise ValueError(
                "No se permiten prendas duplicadas."
            )

        calculated_total = sum(
            item.expected_price_cents
            for item in self.items
        )

        if calculated_total != self.expected_total_cents:
            raise ValueError(
                "El total esperado no coincide "
                "con las prendas seleccionadas."
            )

        return self


class OrderItemResponse(BaseModel):
    publication_id: str
    clothing_id: str
    seller_id: str
    title: str
    price_cents: int = Field(ge=1)


class OrderResponse(BaseModel):
    id: str
    checkout_id: str
    buyer_id: str
    seller_id: str

    items: list[OrderItemResponse] = Field(
        min_length=1,
        max_length=50,
    )

    subtotal_cents: int = Field(ge=0)
    shipping_cents: int = Field(default=0, ge=0)
    total_cents: int = Field(ge=0)

    currency: Literal["USD"] = "USD"

    status: OrderStatus
    payment_status: PaymentStatus

    created_at: datetime
    updated_at: datetime | None = None

    @model_validator(mode="after")
    def validate_order_integrity(self):
        if self.buyer_id == self.seller_id:
            raise ValueError(
                "Comprador y vendedor deben ser distintos."
            )

        if any(
            item.seller_id != self.seller_id
            for item in self.items
        ):
            raise ValueError(
                "El pedido debe pertenecer "
                "a un solo vendedor."
            )

        identifiers = [
            item.publication_id.lower()
            for item in self.items
        ]

        if len(identifiers) != len(set(identifiers)):
            raise ValueError(
                "El pedido contiene prendas duplicadas."
            )

        subtotal = sum(
            item.price_cents
            for item in self.items
        )

        if subtotal != self.subtotal_cents:
            raise ValueError(
                "Subtotal del pedido inconsistente."
            )

        if (
            self.subtotal_cents
            + self.shipping_cents
            != self.total_cents
        ):
            raise ValueError(
                "Total del pedido inconsistente."
            )

        return self


class PaymentResponse(BaseModel):
    id: str
    order_id: str
    method: PaymentMethod
    status: PaymentStatus

    amount_cents: int = Field(ge=0)
    currency: Literal["USD"] = "USD"

    simulated: Literal[True] = True

    reference: str
    created_at: datetime


class OrderStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: OrderStatus


class FavoriteCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    publication_id: str = Field(
        pattern=r"^[a-fA-F0-9]{24}$"
    )


class FavoriteResponse(BaseModel):
    id: str
    publication_id: str
    created_at: datetime


class CheckoutResponse(BaseModel):
    id: str
    buyer_id: str

    orders: list[OrderResponse] = Field(
        min_length=1,
        max_length=50,
    )

    payments: list[PaymentResponse] = Field(
        min_length=1,
        max_length=50,
    )

    total_cents: int = Field(ge=1)

    currency: Literal["USD"] = "USD"
    simulated: Literal[True] = True

    created_at: datetime

    @model_validator(mode="after")
    def validate_checkout_integrity(self):
        orders_by_id = {
            order.id: order
            for order in self.orders
        }

        if len(orders_by_id) != len(self.orders):
            raise ValueError(
                "Existen pedidos duplicados."
            )

        if any(
            order.checkout_id != self.id
            or order.buyer_id != self.buyer_id
            for order in self.orders
        ):
            raise ValueError(
                "Pedidos asociados incorrectamente."
            )

        sellers = [
            order.seller_id
            for order in self.orders
        ]

        if len(sellers) != len(set(sellers)):
            raise ValueError(
                "Existe mas de un pedido por vendedor."
            )

        publications = [
            item.publication_id.lower()
            for order in self.orders
            for item in order.items
        ]

        if (
            len(publications) > 50
            or len(publications) != len(set(publications))
        ):
            raise ValueError(
                "Prendas de compra inconsistentes."
            )

        if len(self.payments) != len(self.orders):
            raise ValueError(
                "Debe existir un pago por pedido."
            )

        payment_order_ids = [
            payment.order_id
            for payment in self.payments
        ]

        if set(payment_order_ids) != set(orders_by_id):
            raise ValueError(
                "Pagos asociados incorrectamente."
            )

        for payment in self.payments:
            order = orders_by_id[payment.order_id]

            if payment.amount_cents != order.total_cents:
                raise ValueError(
                    "Importe del pago inconsistente."
                )

            if payment.status != order.payment_status:
                raise ValueError(
                    "Estado del pago inconsistente."
                )

        if sum(
            order.total_cents
            for order in self.orders
        ) != self.total_cents:
            raise ValueError(
                "Total de compra inconsistente."
            )

        return self


class OrderHistoryResponse(BaseModel):
    items: list[OrderResponse]

    total: int = Field(ge=0)
    page: int = Field(ge=1)
    page_size: int = Field(ge=1, le=50)
    total_pages: int = Field(ge=0)

    has_next: bool
    has_previous: bool
