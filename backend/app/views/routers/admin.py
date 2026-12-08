"""Endpoints administrativos de StylenPL."""

from fastapi import APIRouter, Depends, Query

from backend.app.core.dependencies import require_admin
from backend.app.controllers.admin_controller import AdminController

from backend.app.schemas.admin import (
    AdminDashboardResponse,
    AdminUserResponse,
    AdminUserStatusUpdate,
    AdminClothingResponse,
    AdminExchangeResponse,
    AdminExchangeModeration,
    AdminExchangeRequestResponse,
    AdminAuditResponse,
    AdminActionResponse,
)


router = APIRouter(
    prefix="/admin",
    tags=["Administracion"],
    dependencies=[Depends(require_admin)],
)


@router.get(
    "/dashboard",
    response_model=AdminDashboardResponse,
)
async def dashboard():
    controller = AdminController()
    return await controller.dashboard()


@router.get(
    "/users",
    response_model=list[AdminUserResponse],
)
async def list_users(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    search: str | None = Query(default=None, max_length=100),
    role: str | None = Query(default=None),
    is_active: bool | None = Query(default=None),
):
    controller = AdminController()

    return await controller.list_users(
        skip=skip,
        limit=limit,
        search=search,
        role=role,
        is_active=is_active,
    )


@router.get(
    "/users/{user_id}",
    response_model=AdminUserResponse,
)
async def get_user(user_id: str):
    controller = AdminController()
    return await controller.get_user(user_id)


@router.patch(
    "/users/{user_id}/status",
    response_model=AdminActionResponse,
)
async def update_user_status(
    user_id: str,
    data: AdminUserStatusUpdate,
    admin_id: str = Depends(require_admin),
):
    controller = AdminController()

    return await controller.update_user_status(
        admin_id=admin_id,
        user_id=user_id,
        data=data,
    )


@router.get(
    "/clothing",
    response_model=list[AdminClothingResponse],
)
async def list_clothing(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    category: str | None = Query(default=None),
):
    controller = AdminController()

    return await controller.list_clothing(
        skip=skip,
        limit=limit,
        category=category,
    )


@router.get(
    "/exchanges",
    response_model=list[AdminExchangeResponse],
)
async def list_exchanges(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    status: str | None = Query(default=None),
):
    controller = AdminController()

    return await controller.list_exchanges(
        skip=skip,
        limit=limit,
        status=status,
    )


@router.post(
    "/exchanges/{exchange_id}/moderate",
    response_model=AdminActionResponse,
)
async def moderate_exchange(
    exchange_id: str,
    data: AdminExchangeModeration,
    admin_id: str = Depends(require_admin),
):
    controller = AdminController()

    return await controller.moderate_exchange(
        admin_id=admin_id,
        exchange_id=exchange_id,
        data=data,
    )


@router.get(
    "/requests",
    response_model=list[AdminExchangeRequestResponse],
)
async def list_requests(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    status: str | None = Query(default=None),
):
    controller = AdminController()

    return await controller.list_requests(
        skip=skip,
        limit=limit,
        status=status,
    )


@router.get(
    "/audit",
    response_model=list[AdminAuditResponse],
)
async def list_audit_logs(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
):
    controller = AdminController()

    return await controller.list_audit_logs(
        skip=skip,
        limit=limit,
    )
