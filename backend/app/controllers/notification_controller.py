"""HTTP controller for private notifications."""

import logging

from fastapi import HTTPException
from pydantic import ValidationError
from pymongo.errors import PyMongoError

from backend.app.services.notification_service import (
    NotificationService,
    NotificationNotFoundError,
)


logger = logging.getLogger(__name__)


class NotificationController:
    """HTTP boundary for notification operations."""

    def __init__(self, service=None):
        self.service = (
            service
            if service is not None
            else NotificationService()
        )

    @staticmethod
    async def execute(operation, *args, **kwargs):
        try:
            return await operation(*args, **kwargs)

        except HTTPException:
            raise

        except NotificationNotFoundError as exc:
            raise HTTPException(
                status_code=404,
                detail="Notificaci\u00f3n no encontrada.",
            ) from exc

        except ValidationError as exc:
            logger.error("Invalid internal notification model")

            raise HTTPException(
                status_code=500,
                detail="No se pudo procesar la notificaci\u00f3n.",
            ) from exc

        except ValueError as exc:
            raise HTTPException(
                status_code=400,
                detail="Par\u00e1metros inv\u00e1lidos.",
            ) from exc

        except PermissionError as exc:
            raise HTTPException(
                status_code=403,
                detail="Operaci\u00f3n no autorizada.",
            ) from exc

        except PyMongoError as exc:
            logger.error("Notification persistence unavailable")

            raise HTTPException(
                status_code=503,
                detail="Servicio de notificaciones no disponible.",
            ) from exc

        except RuntimeError as exc:
            logger.error("Notification consistency failure")

            raise HTTPException(
                status_code=500,
                detail="No se pudo completar la operaci\u00f3n.",
            ) from exc

    async def list_notifications(
        self,
        user_id,
        page=1,
        page_size=20,
        unread_only=False,
    ):
        return await self.execute(
            self.service.list_notifications,
            user_id,
            page=page,
            page_size=page_size,
            unread_only=unread_only,
        )

    async def get_unread_count(self, user_id):
        return await self.execute(
            self.service.get_unread_count,
            user_id,
        )

    async def get_notification(
        self,
        user_id,
        notification_id,
    ):
        return await self.execute(
            self.service.get_notification,
            user_id,
            notification_id,
        )

    async def mark_as_read(
        self,
        user_id,
        notification_id,
    ):
        return await self.execute(
            self.service.mark_as_read,
            user_id,
            notification_id,
        )

    async def mark_all_as_read(self, user_id):
        return await self.execute(
            self.service.mark_all_as_read,
            user_id,
        )
