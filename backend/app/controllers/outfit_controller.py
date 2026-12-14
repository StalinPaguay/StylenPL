"""Controlador de conjuntos personales."""

from fastapi import HTTPException

from backend.app.schemas.outfit import OutfitCreate, OutfitResponse
from backend.app.services.outfit_service import OutfitService


class OutfitController:

    def __init__(self, service=None):
        self.service = service if service is not None else OutfitService()

    async def create(self, owner_id, data: OutfitCreate):
        try:
            result = await self.service.create(owner_id, data)
            return OutfitResponse(**result)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    async def list_by_owner(self, owner_id):
        results = await self.service.list_by_owner(owner_id)
        return [OutfitResponse(**item) for item in results]

    async def get_by_id(self, outfit_id, owner_id):
        result = await self.service.get_by_id(outfit_id, owner_id)

        if result is None:
            raise HTTPException(status_code=404, detail="Outfit no encontrado")

        return OutfitResponse(**result)

    async def update(self, outfit_id, owner_id, data: OutfitCreate):
        try:
            result = await self.service.update(outfit_id, owner_id, data)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

        if result is None:
            raise HTTPException(status_code=404, detail="Outfit no encontrado")

        return OutfitResponse(**result)

    async def toggle_favorite(self, outfit_id, owner_id):
        result = await self.service.toggle_favorite(outfit_id, owner_id)

        if result is None:
            raise HTTPException(status_code=404, detail="Outfit no encontrado")

        return OutfitResponse(**result)

    async def delete(self, outfit_id, owner_id):
        deleted = await self.service.delete(outfit_id, owner_id)

        if not deleted:
            raise HTTPException(status_code=404, detail="Outfit no encontrado")
