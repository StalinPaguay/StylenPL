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


from fastapi import Path as RatingPath

from backend.app.controllers.admin_rating_controller import (
    AdminRatingController,
)

from backend.app.schemas.rating import (
    RatingModerationUpdate,
    RatingPageResponse,
    RatingResponse,
    RatingResourceType,
    RatingStatus,
)

from backend.app.controllers.admin_commerce_controller import (
    AdminCommerceController,
)
from backend.app.schemas.admin_commerce import (
    AdminOrderPage,
    AdminPaymentPage,
    AdminCommerceStatistics,
    AdminSustainabilityStatistics,
)
from backend.app.schemas.commerce import (
    OrderStatus,
    PaymentStatus,
    PaymentMethod,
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

admin_rating_controller = AdminRatingController()


@router.get(
    "/ratings",
    response_model=RatingPageResponse,
)
async def list_admin_ratings(
    page: int = Query(default=1, ge=1, le=10000),
    page_size: int = Query(default=20, ge=1, le=50),
    status: RatingStatus | None = Query(default=None),
    resource_type: RatingResourceType | None = Query(default=None),
    score: int | None = Query(default=None, ge=1, le=5),
    admin_id: str = Depends(require_admin),
):
    return await admin_rating_controller.list_ratings(
        admin_id=admin_id,
        page=page,
        page_size=page_size,
        status=status.value if status is not None else None,
        resource_type=(
            resource_type.value
            if resource_type is not None
            else None
        ),
        score=score,
    )


@router.patch(
    "/ratings/{rating_id}/moderation",
    response_model=RatingResponse,
)
async def moderate_admin_rating(
    data: RatingModerationUpdate,
    rating_id: str = RatingPath(
        ...,
        min_length=24,
        max_length=24,
        pattern=r"^[a-f0-9]{24}$",
    ),
    admin_id: str = Depends(require_admin),
):
    return await admin_rating_controller.moderate_rating(
        admin_id=admin_id,
        rating_id=rating_id,
        payload=data,
    )


# Read-only administrative commerce.

@router.get("/orders", response_model=AdminOrderPage)
async def list_admin_orders(
    page: int = Query(default=1, ge=1, le=10000),
    page_size: int = Query(default=20, ge=1, le=50),
    status: OrderStatus | None = Query(default=None),
    payment_status: PaymentStatus | None = Query(default=None),
    admin_id: str = Depends(require_admin),
):
    return await AdminCommerceController().list_orders(
        admin_id,
        page=page,
        page_size=page_size,
        status=status,
        payment_status=payment_status,
    )


@router.get("/payments", response_model=AdminPaymentPage)
async def list_admin_payments(
    page: int = Query(default=1, ge=1, le=10000),
    page_size: int = Query(default=20, ge=1, le=50),
    status: PaymentStatus | None = Query(default=None),
    method: PaymentMethod | None = Query(default=None),
    admin_id: str = Depends(require_admin),
):
    return await AdminCommerceController().list_payments(
        admin_id,
        page=page,
        page_size=page_size,
        status=status,
        method=method,
    )


@router.get(
    "/commerce/statistics",
    response_model=AdminCommerceStatistics,
)
async def get_admin_commerce_statistics(
    admin_id: str = Depends(require_admin),
):
    return await (
        AdminCommerceController().get_commerce_statistics(
            admin_id
        )
    )


@router.get(
    "/sustainability/statistics",
    response_model=AdminSustainabilityStatistics,
)
async def get_admin_sustainability_statistics(
    admin_id: str = Depends(require_admin),
):
    return await (
        AdminCommerceController().get_sustainability_statistics(
            admin_id
        )
    )
