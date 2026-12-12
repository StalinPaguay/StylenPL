"""Business logic for internal user notifications."""

from datetime import datetime, timezone

from backend.app.repositories.notification_repository import (
    NotificationRepository,
)

from backend.app.schemas.notification import (
    EVENT_ROUTES,
    NotificationType,
    NotificationCreate,
    NotificationResponse,
    NotificationPageResponse,
    NotificationUnreadResponse,
    NotificationReadAllResponse,
)


EVENT_MESSAGES = {
    NotificationType.EXCHANGE_REQUEST_RECEIVED: (
        "Nueva solicitud de intercambio",
        "Has recibido una solicitud de intercambio.",
    ),
    NotificationType.EXCHANGE_REQUEST_ACCEPTED: (
        "Solicitud aceptada",
        "Tu solicitud de intercambio ha sido aceptada.",
    ),
    NotificationType.EXCHANGE_REQUEST_REJECTED: (
        "Solicitud rechazada",
        "Tu solicitud de intercambio ha sido rechazada.",
    ),
    NotificationType.EXCHANGE_REQUEST_CANCELLED: (
        "Solicitud cancelada",
        "Una solicitud de intercambio ha sido cancelada.",
    ),
    NotificationType.EXCHANGE_COMPLETED: (
        "Intercambio completado",
        "Tu intercambio se ha completado correctamente.",
    ),
    NotificationType.PURCHASE_CONFIRMED: (
        "Compra confirmada",
        "Tu compra y el pago simulado han sido confirmados.",
    ),
    NotificationType.SALE_CONFIRMED: (
        "Nueva venta confirmada",
        "Tienes una nueva venta confirmada.",
    ),
    NotificationType.ORDER_PREPARING: (
        "Pedido en preparaci\u00f3n",
        "El vendedor est\u00e1 preparando tu pedido.",
    ),
    NotificationType.ORDER_SHIPPED: (
        "Pedido enviado",
        "Tu pedido ha sido marcado como enviado.",
    ),
    NotificationType.ORDER_DELIVERED: (
        "Pedido entregado",
        "La entrega del pedido ha sido confirmada.",
    ),
    NotificationType.RATING_RECEIVED: (
        "Nueva calificaci\u00f3n",
        "Has recibido una nueva calificaci\u00f3n.",
    ),
}


class NotificationNotFoundError(LookupError):
    """Notification does not exist for the authenticated user."""


class NotificationService:
    """Coordinate notification events and private history."""

    DEFAULT_PAGE_SIZE = 20

    def __init__(self, repository=None):
        self.repository = (
            repository
            if repository is not None
            else NotificationRepository()
        )

    @staticmethod
    def normalize_datetime(value):
        if not isinstance(value, datetime):
            raise ValueError(
                "Fecha de notificacion invalida."
            )

        if value.tzinfo is None or value.utcoffset() is None:
            return value.replace(
                tzinfo=timezone.utc
            )

        return value.astimezone(
            timezone.utc
        )

    @classmethod
    def serialize(cls, document):
        if document is None:
            raise NotificationNotFoundError(
                "Notificacion no encontrada."
            )

        read_at = document.get("read_at")

        return NotificationResponse(
            id=str(document["_id"]),
            type=document["type"],
            title=document["title"],
            message=document["message"],
            resource_type=document["resource_type"],
            resource_id=str(document["resource_id"]),
            destination=document["destination"],
            is_read=document["is_read"],
            created_at=cls.normalize_datetime(
                document["created_at"]
            ),
            read_at=(
                cls.normalize_datetime(read_at)
                if read_at is not None
                else None
            ),
        )

    @staticmethod
    def build_event_key(
        notification_type,
        resource_id,
    ):
        notification_type = NotificationType(
            notification_type
        )

        resource_id = NotificationRepository.validate_id(
            resource_id
        )

        return (
            f"{notification_type.value}:"
            f"{resource_id}"
        )

    async def emit(
        self,
        *,
        user_id,
        notification_type,
        resource_id,
        session,
    ):
        NotificationRepository.require_transaction(
            session
        )

        notification_type = NotificationType(
            notification_type
        )

        user_id = NotificationRepository.validate_id(
            user_id
        )

        resource_id = NotificationRepository.validate_id(
            resource_id
        )

        resource_type, destination = EVENT_ROUTES[
            notification_type
        ]

        title, message = EVENT_MESSAGES[
            notification_type
        ]

        event = NotificationCreate(
            user_id=user_id,
            event_key=self.build_event_key(
                notification_type,
                resource_id,
            ),
            type=notification_type,
            title=title,
            message=message,
            resource_type=resource_type,
            resource_id=resource_id,
            destination=destination,
        )

        document = await self.repository.create(
            user_id=event.user_id,
            event_key=event.event_key,
            notification_type=event.type.value,
            title=event.title,
            message=event.message,
            resource_type=event.resource_type.value,
            resource_id=event.resource_id,
            destination=event.destination.value,
            session=session,
        )

        return self.serialize(document)

    async def list_notifications(
        self,
        user_id,
        page=1,
        page_size=DEFAULT_PAGE_SIZE,
        unread_only=False,
    ):
        user_id = NotificationRepository.validate_id(
            user_id
        )

        documents, total = (
            await self.repository.find_by_user(
                user_id,
                page=page,
                page_size=page_size,
                unread_only=unread_only,
            )
        )

        unread_count = (
            await self.repository.count_unread(
                user_id
            )
        )

        total_pages = (
            total + page_size - 1
        ) // page_size

        return NotificationPageResponse(
            items=[
                self.serialize(document)
                for document in documents
            ],
            total=total,
            unread_count=unread_count,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
            unread_only=unread_only,
            has_next=page < total_pages,
            has_previous=page > 1,
        )

    async def get_unread_count(self, user_id):
        user_id = NotificationRepository.validate_id(
            user_id
        )

        count = await self.repository.count_unread(
            user_id
        )

        return NotificationUnreadResponse(
            unread_count=count
        )

    async def get_notification(
        self,
        user_id,
        notification_id,
    ):
        user_id = NotificationRepository.validate_id(
            user_id
        )

        notification_id = (
            NotificationRepository.validate_id(
                notification_id
            )
        )

        document = (
            await self.repository.find_by_user_and_id(
                user_id,
                notification_id,
            )
        )

        return self.serialize(document)

    async def mark_as_read(
        self,
        user_id,
        notification_id,
    ):
        user_id = NotificationRepository.validate_id(
            user_id
        )

        notification_id = (
            NotificationRepository.validate_id(
                notification_id
            )
        )

        document = await self.repository.mark_as_read(
            user_id,
            notification_id,
        )

        return self.serialize(document)

    async def mark_all_as_read(self, user_id):
        user_id = NotificationRepository.validate_id(
            user_id
        )

        updated_count = (
            await self.repository.mark_all_as_read(
                user_id
            )
        )

        unread_count = (
            await self.repository.count_unread(
                user_id
            )
        )

        return NotificationReadAllResponse(
            updated_count=updated_count,
            unread_count=unread_count,
        )
