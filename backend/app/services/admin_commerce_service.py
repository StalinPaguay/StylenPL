"""Administrative commerce business rules."""

from backend.app.repositories.admin_commerce_repository import (
    AdminCommerceRepository,
)
from backend.app.repositories.admin_repository import (
    AdminRepository,
)
from backend.app.services.order_service import OrderService
from backend.app.schemas.admin_commerce import (
    AdminOrderQuery,
    AdminPaymentQuery,
    AdminOrderPage,
    AdminPaymentPage,
    AdminCommerceStatistics,
    AdminSustainabilityStatistics,
)


class AdminCommerceService:
    """Read-only supervision of simulated commercial activity."""

    def __init__(
        self,
        repository=None,
        admin_repository=None,
    ):
        self.repository = (
            repository
            if repository is not None
            else AdminCommerceRepository()
        )

        self.admin = (
            admin_repository
            if admin_repository is not None
            else AdminRepository()
        )

    async def authorize(self, admin_id):
        await self.admin.require_active_admin(admin_id)

    async def list_orders(
        self,
        admin_id,
        page=1,
        page_size=20,
        status=None,
        payment_status=None,
    ):
        await self.authorize(admin_id)

        query = AdminOrderQuery(
            page=page,
            page_size=page_size,
            status=status,
            payment_status=payment_status,
        )

        result = await self.repository.list_orders(
            **query.model_dump()
        )

        result = dict(result)

        result["items"] = [
            OrderService.serialize_order(document)
            for document in result["items"]
        ]

        return AdminOrderPage.model_validate(result)

    async def list_payments(
        self,
        admin_id,
        page=1,
        page_size=20,
        status=None,
        method=None,
    ):
        await self.authorize(admin_id)

        query = AdminPaymentQuery(
            page=page,
            page_size=page_size,
            status=status,
            method=method,
        )

        result = await self.repository.list_payments(
            **query.model_dump()
        )

        result = dict(result)

        result["items"] = [
            OrderService.serialize_payment(document)
            for document in result["items"]
        ]

        return AdminPaymentPage.model_validate(result)

    async def get_commerce_statistics(self, admin_id):
        await self.authorize(admin_id)

        result = await self.repository.commerce_statistics()

        return AdminCommerceStatistics.model_validate(result)

    async def get_sustainability_statistics(self, admin_id):
        await self.authorize(admin_id)

        result = await self.repository.sustainability_statistics()

        return AdminSustainabilityStatistics.model_validate(result)
