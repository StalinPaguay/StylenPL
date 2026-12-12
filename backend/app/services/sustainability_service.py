"""Personal sustainability business logic."""

from backend.app.repositories.sustainability_repository import (
    SustainabilityRepository,
)
from backend.app.schemas.sustainability import (
    SustainabilityResponse,
)


class SustainabilityService:
    def __init__(self, repository=None):
        self.repository = (
            SustainabilityRepository()
            if repository is None
            else repository
        )

    async def get_statistics(self, user_id):
        result = await self.repository.get_statistics(user_id)

        return SustainabilityResponse.model_validate(result)
