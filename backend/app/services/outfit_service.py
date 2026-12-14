"""Logica de negocio del armario virtual."""

from datetime import datetime, timezone

from backend.app.repositories.outfit_repository import OutfitRepository
from backend.app.repositories.clothing_repository import ClothingRepository


class OutfitService:

    def __init__(self, repository=None, clothing_repository=None):
        self.repository = repository if repository is not None else OutfitRepository()
        self.clothing_repository = (
            clothing_repository
            if clothing_repository is not None
            else ClothingRepository()
        )

    async def validate_clothes(self, owner_id, clothing_ids):
        categories = {}

        for clothing_id in clothing_ids:
            clothing = await self.clothing_repository.find_by_id_and_owner(
                clothing_id, owner_id
            )

            if clothing is None:
                raise ValueError(
                    "Todas las prendas deben pertenecer a tu armario."
                )

            category = clothing["category"]
            categories[category] = categories.get(category, 0) + 1

            if category not in {"accesorio", "otro"} and categories[category] > 1:
                raise ValueError(
                    f"No puedes combinar dos prendas de la categoria {category}."
                )

        if "vestido" in categories and (
            "pantalon" in categories or "camiseta" in categories
        ):
            raise ValueError(
                "Un vestido sustituye a la prenda superior e inferior."
            )

    async def serialize(self, document):
        missing = []

        for clothing_id in document["clothing_ids"]:
            clothing = await self.clothing_repository.find_by_id_and_owner(
                clothing_id, document["owner_id"]
            )

            if clothing is None:
                missing.append(clothing_id)

        return {
            "id": str(document["_id"]),
            "owner_id": document["owner_id"],
            "name": document["name"],
            "clothing_ids": document["clothing_ids"],
            "occasion": document.get("occasion", "casual"),
            "description": document.get("description", ""),
            "favorite": document.get("favorite", False),
            "planned_date": document.get("planned_date"),
            "created_at": document["created_at"],
            "updated_at": document["updated_at"],
            "missing_clothing_ids": missing,
        }

    async def create(self, owner_id, data):
        await self.validate_clothes(owner_id, data.clothing_ids)

        now = datetime.now(timezone.utc)

        document = {
            **data.model_dump(mode="json"),
            "owner_id": owner_id,
            "created_at": now,
            "updated_at": now,
        }

        result = await self.repository.create(document)
        return await self.serialize(result)

    async def list_by_owner(self, owner_id):
        documents = await self.repository.find_by_owner(owner_id)
        return [await self.serialize(item) for item in documents]

    async def get_by_id(self, outfit_id, owner_id):
        document = await self.repository.find_by_id_and_owner(
            outfit_id, owner_id
        )

        return await self.serialize(document) if document else None

    async def update(self, outfit_id, owner_id, data):
        current = await self.repository.find_by_id_and_owner(
            outfit_id, owner_id
        )

        if current is None:
            return None

        await self.validate_clothes(owner_id, data.clothing_ids)

        changes = {
            **data.model_dump(mode="json"),
            "updated_at": datetime.now(timezone.utc),
        }

        result = await self.repository.update(
            outfit_id, owner_id, changes
        )

        return await self.serialize(result) if result else None

    async def toggle_favorite(self, outfit_id, owner_id):
        current = await self.repository.find_by_id_and_owner(
            outfit_id, owner_id
        )

        if current is None:
            return None

        result = await self.repository.update(
            outfit_id,
            owner_id,
            {
                "favorite": not current.get("favorite", False),
                "updated_at": datetime.now(timezone.utc),
            },
        )

        return await self.serialize(result) if result else None

    async def delete(self, outfit_id, owner_id):
        return await self.repository.delete(outfit_id, owner_id)
