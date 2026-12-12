"""Administrative rating moderation business rules."""

from backend.app.repositories.admin_repository import AdminRepository
from backend.app.repositories.rating_repository import RatingRepository

from backend.app.schemas.rating import RatingModerationUpdate

from backend.app.services.rating_service import (
    RatingService,
    RatingNotFoundError,
    RatingConflictError,
)


class AdminRatingService:
    """Manage rating visibility without deleting historical records."""

    def __init__(
        self,
        rating_repository=None,
        admin_repository=None,
    ):
        self.ratings = (
            rating_repository
            if rating_repository is not None
            else RatingRepository()
        )

        self.admin = (
            admin_repository
            if admin_repository is not None
            else AdminRepository()
        )

        self.rating_service = RatingService(
            rating_repository=self.ratings,
        )

    async def list_ratings(
        self,
        admin_id,
        page=1,
        page_size=20,
        status=None,
        resource_type=None,
        score=None,
    ):
        self.ratings.validate_id(admin_id)

        await self.admin.require_active_admin(admin_id)

        self.ratings.validate_pagination(page, page_size)

        documents, total = await self.ratings.list_for_admin(
            page=page,
            page_size=page_size,
            status=status,
            resource_type=resource_type,
            score=score,
        )

        return self.rating_service.serialize_page(
            documents,
            total,
            page,
            page_size,
        )

    async def moderate_rating(
        self,
        admin_id,
        rating_id,
        payload: RatingModerationUpdate,
    ):
        self.ratings.validate_id(admin_id)
        self.ratings.validate_id(rating_id)

        if not isinstance(payload, RatingModerationUpdate):
            payload = RatingModerationUpdate.model_validate(payload)

        new_status = payload.status.value
        reason = payload.reason.strip()

        if not 5 <= len(reason) <= 300:
            raise ValueError("Motivo de moderacion invalido.")

        if any(ord(char) < 32 for char in reason):
            raise ValueError("Motivo de moderacion invalido.")

        async with self.rating_service.transaction() as session:
            await self.admin.require_active_admin(
                admin_id,
                session=session,
            )

            current = await self.ratings.find_by_id(
                rating_id,
                session=session,
            )

            if current is None:
                raise RatingNotFoundError(
                    "Calificacion no encontrada."
                )

            previous_status = current["status"]

            if previous_status == new_status:
                raise RatingConflictError(
                    "La calificacion ya tiene ese estado."
                )

            updated = await self.ratings.moderate(
                rating_id=rating_id,
                expected_status=previous_status,
                new_status=new_status,
                admin_id=admin_id,
                reason=reason,
                session=session,
            )

            if updated is None:
                raise RatingConflictError(
                    "La calificacion cambio. Actualice el listado."
                )

            await self.admin.record_rating_moderation(
                admin_id=admin_id,
                rating_id=rating_id,
                previous_status=previous_status,
                new_status=new_status,
                reason=reason,
                session=session,
            )

            result = self.rating_service.serialize(updated)

        return result
