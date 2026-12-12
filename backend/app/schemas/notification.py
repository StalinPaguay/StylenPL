"""Data contracts for internal notifications."""

from enum import Enum
from typing import Annotated

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    AwareDatetime,
    model_validator,
)


NotificationId = Annotated[
    str,
    Field(
        min_length=24,
        max_length=24,
        pattern=r"^[a-f0-9]{24}$",
    ),
]

NotificationTitle = Annotated[
    str,
    Field(
        min_length=1,
        max_length=120,
    ),
]

NotificationMessage = Annotated[
    str,
    Field(
        min_length=1,
        max_length=500,
    ),
]

EventKey = Annotated[
    str,
    Field(
        min_length=1,
        max_length=160,
        pattern=r"^[a-zA-Z0-9:_-]+$",
    ),
]


class NotificationType(str, Enum):
    EXCHANGE_REQUEST_RECEIVED = "exchange_request_received"
    EXCHANGE_REQUEST_ACCEPTED = "exchange_request_accepted"
    EXCHANGE_REQUEST_REJECTED = "exchange_request_rejected"
    EXCHANGE_REQUEST_CANCELLED = "exchange_request_cancelled"
    EXCHANGE_COMPLETED = "exchange_completed"
    PURCHASE_CONFIRMED = "purchase_confirmed"
    SALE_CONFIRMED = "sale_confirmed"
    ORDER_PREPARING = "order_preparing"
    ORDER_SHIPPED = "order_shipped"
    ORDER_DELIVERED = "order_delivered"
    RATING_RECEIVED = "rating_received"


class NotificationResource(str, Enum):
    EXCHANGE_REQUEST = "exchange_request"
    EXCHANGE = "exchange"
    ORDER = "order"
    CHECKOUT = "checkout"
    RATING = "rating"


class NotificationDestination(str, Enum):
    EXCHANGES = "exchanges"
    ORDERS = "orders"
    PROFILE = "profile"


EVENT_ROUTES = {
    NotificationType.EXCHANGE_REQUEST_RECEIVED: (
        NotificationResource.EXCHANGE_REQUEST,
        NotificationDestination.EXCHANGES,
    ),
    NotificationType.EXCHANGE_REQUEST_ACCEPTED: (
        NotificationResource.EXCHANGE_REQUEST,
        NotificationDestination.EXCHANGES,
    ),
    NotificationType.EXCHANGE_REQUEST_REJECTED: (
        NotificationResource.EXCHANGE_REQUEST,
        NotificationDestination.EXCHANGES,
    ),
    NotificationType.EXCHANGE_REQUEST_CANCELLED: (
        NotificationResource.EXCHANGE_REQUEST,
        NotificationDestination.EXCHANGES,
    ),
    NotificationType.EXCHANGE_COMPLETED: (
        NotificationResource.EXCHANGE,
        NotificationDestination.EXCHANGES,
    ),
    NotificationType.PURCHASE_CONFIRMED: (
        NotificationResource.CHECKOUT,
        NotificationDestination.ORDERS,
    ),
    NotificationType.SALE_CONFIRMED: (
        NotificationResource.ORDER,
        NotificationDestination.ORDERS,
    ),
    NotificationType.ORDER_PREPARING: (
        NotificationResource.ORDER,
        NotificationDestination.ORDERS,
    ),
    NotificationType.ORDER_SHIPPED: (
        NotificationResource.ORDER,
        NotificationDestination.ORDERS,
    ),
    NotificationType.ORDER_DELIVERED: (
        NotificationResource.ORDER,
        NotificationDestination.ORDERS,
    ),
    NotificationType.RATING_RECEIVED: (
        NotificationResource.RATING,
        NotificationDestination.PROFILE,
    ),
}


class NotificationContent(BaseModel):
    """Common notification information."""

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    type: NotificationType
    title: NotificationTitle
    message: NotificationMessage
    resource_type: NotificationResource
    resource_id: NotificationId
    destination: NotificationDestination

    @model_validator(mode="after")
    def validate_event_route(self):
        expected = EVENT_ROUTES[self.type]

        if (
            self.resource_type,
            self.destination,
        ) != expected:
            raise ValueError(
                "El recurso y destino no corresponden al evento."
            )

        return self


class NotificationCreate(NotificationContent):
    """Internal creation contract, not a public request."""

    user_id: NotificationId
    event_key: EventKey


class NotificationResponse(NotificationContent):
    """Private notification returned to its recipient."""

    id: NotificationId
    is_read: Annotated[
        bool,
        Field(strict=True),
    ]

    created_at: AwareDatetime
    read_at: AwareDatetime | None = None

    @model_validator(mode="after")
    def validate_read_state(self):
        if self.is_read and self.read_at is None:
            raise ValueError(
                "Una notificacion leida requiere fecha de lectura."
            )

        if not self.is_read and self.read_at is not None:
            raise ValueError(
                "Una notificacion no leida no admite fecha de lectura."
            )

        if (
            self.read_at is not None
            and self.read_at < self.created_at
        ):
            raise ValueError(
                "La fecha de lectura no puede preceder al evento."
            )

        return self


class NotificationPageResponse(BaseModel):
    """Paginated notification history."""

    model_config = ConfigDict(extra="forbid")

    items: Annotated[
        list[NotificationResponse],
        Field(max_length=50),
    ]

    total: Annotated[
        int,
        Field(strict=True, ge=0),
    ]

    unread_count: Annotated[
        int,
        Field(strict=True, ge=0),
    ]

    page: Annotated[
        int,
        Field(strict=True, ge=1, le=10000),
    ]

    page_size: Annotated[
        int,
        Field(strict=True, ge=1, le=50),
    ]

    total_pages: Annotated[
        int,
        Field(strict=True, ge=0),
    ]

    unread_only: Annotated[
        bool,
        Field(strict=True),
    ]

    has_next: Annotated[
        bool,
        Field(strict=True),
    ]

    has_previous: Annotated[
        bool,
        Field(strict=True),
    ]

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
                "La pagina supera el limite permitido."
            )

        if self.has_next != (
            self.page < self.total_pages
        ):
            raise ValueError(
                "Indicador de pagina siguiente inconsistente."
            )

        if self.has_previous != (self.page > 1):
            raise ValueError(
                "Indicador de pagina anterior inconsistente."
            )

        ids = [item.id for item in self.items]

        if len(ids) != len(set(ids)):
            raise ValueError(
                "La pagina contiene notificaciones duplicadas."
            )

        if self.unread_only and any(
            item.is_read for item in self.items
        ):
            raise ValueError(
                "El filtro contiene notificaciones leidas."
            )

        return self


class NotificationUnreadResponse(BaseModel):
    """Unread notification counter."""

    model_config = ConfigDict(extra="forbid")

    unread_count: Annotated[
        int,
        Field(strict=True, ge=0),
    ]


class NotificationReadAllResponse(BaseModel):
    """Result of marking notifications as read."""

    model_config = ConfigDict(extra="forbid")

    updated_count: Annotated[
        int,
        Field(strict=True, ge=0),
    ]

    unread_count: Annotated[
        int,
        Field(strict=True, ge=0),
    ]
