"""Authenticated notification endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query

from backend.app.core.dependencies import require_standard_user

from backend.app.controllers.notification_controller import (
    NotificationController,
)

from backend.app.schemas.notification import (
    NotificationResponse,
    NotificationPageResponse,
    NotificationUnreadResponse,
    NotificationReadAllResponse,
)


router = APIRouter(
    prefix="/notifications",
    tags=["Notifications"],
)

controller = NotificationController()

NotificationPathId = Annotated[
    str,
    Path(
        min_length=24,
        max_length=24,
        pattern=r"^[a-f0-9]{24}$",
    ),
]

AuthenticatedUserId = Annotated[
    str,
    Depends(require_standard_user),
]


@router.get(
    "/",
    response_model=NotificationPageResponse,
)
async def list_notifications(
    user_id: AuthenticatedUserId,
    page: int = Query(1, ge=1, le=10000),
    page_size: int = Query(20, ge=1, le=50),
    unread_only: bool = Query(False),
):
    return await controller.list_notifications(
        user_id,
        page=page,
        page_size=page_size,
        unread_only=unread_only,
    )


@router.get(
    "/unread-count",
    response_model=NotificationUnreadResponse,
)
async def get_unread_count(
    user_id: AuthenticatedUserId,
):
    return await controller.get_unread_count(
        user_id,
    )


@router.patch(
    "/read-all",
    response_model=NotificationReadAllResponse,
)
async def mark_all_as_read(
    user_id: AuthenticatedUserId,
):
    return await controller.mark_all_as_read(
        user_id,
    )


@router.get(
    "/{notification_id}",
    response_model=NotificationResponse,
)
async def get_notification(
    notification_id: NotificationPathId,
    user_id: AuthenticatedUserId,
):
    return await controller.get_notification(
        user_id,
        notification_id,
    )


@router.patch(
    "/{notification_id}/read",
    response_model=NotificationResponse,
)
async def mark_as_read(
    notification_id: NotificationPathId,
    user_id: AuthenticatedUserId,
):
    return await controller.mark_as_read(
        user_id,
        notification_id,
    )
