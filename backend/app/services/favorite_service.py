"""Reglas de negocio de favoritos de StylenPL."""

from datetime import datetime, timezone

from backend.app.repositories.favorite_repository import (
    FavoriteRepository,
)
from backend.app.repositories.exchange_repository import (
    ExchangeRepository,
)
from backend.app.repositories.clothing_repository import (
    ClothingRepository,
)
from backend.app.schemas.commerce import FavoriteResponse


class FavoriteService:
    """Gestion de favoritos del usuario autenticado."""

    def __init__(
        self,
        favorite_repository=None,
        exchange_repository=None,
        clothing_repository=None,
    ):
        self.favorite_repository = (
            favorite_repository
            if favorite_repository is not None
            else FavoriteRepository()
        )

        self.exchange_repository = (
            exchange_repository
            if exchange_repository is not None
            else ExchangeRepository()
        )

        self.clothing_repository = (
            clothing_repository
            if clothing_repository is not None
            else ClothingRepository()
        )

    @staticmethod
    def serialize_favorite(document):
        if not isinstance(document, dict):
            raise RuntimeError(
                "Registro de favorito inconsistente."
            )

        created_at = document.get("created_at")

        if not isinstance(created_at, datetime):
            raise RuntimeError(
                "Fecha de favorito inconsistente."
            )

        if created_at.tzinfo is None:
            created_at = created_at.replace(
                tzinfo=timezone.utc
            )

        return FavoriteResponse(
            id=FavoriteRepository.validate_id(
                str(document["_id"])
            ),
            publication_id=FavoriteRepository.validate_id(
                document["publication_id"]
            ),
            created_at=created_at,
        )

    async def require_available_publication(
        self,
        user_id,
        publication_id,
    ):
        publication = (
            await self.exchange_repository.find_by_id(
                publication_id
            )
        )

        if not publication:
            raise ValueError(
                "La publicacion no existe."
            )

        owner_id = publication.get("owner_id")
        clothing_id = publication.get("clothing_id")

        if not owner_id or not clothing_id:
            raise RuntimeError(
                "Publicacion inconsistente."
            )

        owner_id = FavoriteRepository.validate_id(
            str(owner_id)
        )

        clothing_id = FavoriteRepository.validate_id(
            str(clothing_id)
        )

        if owner_id == user_id:
            raise PermissionError(
                "No puedes guardar tus propias publicaciones."
            )

        if publication.get("status") != "disponible":
            raise ValueError(
                "La publicacion no esta disponible."
            )

        mode = publication.get(
            "mode",
            "intercambio",
        )

        if mode not in {
            "venta",
            "intercambio",
            "ambos",
        }:
            raise RuntimeError(
                "Modalidad de publicacion inconsistente."
            )

        clothing = (
            await self.clothing_repository
            .find_by_id_and_owner(
                clothing_id,
                owner_id,
            )
        )

        if not clothing:
            raise ValueError(
                "La prenda no esta disponible."
            )

        return publication

    async def list_favorites(
        self,
        user_id,
        page=1,
        page_size=20,
    ):
        user_id = FavoriteRepository.validate_id(
            user_id
        )

        FavoriteRepository.validate_pagination(
            page,
            page_size,
        )

        documents = (
            await self.favorite_repository.find_by_user(
                user_id,
                page=page,
                page_size=page_size,
            )
        )

        total = (
            await self.favorite_repository.count_by_user(
                user_id
            )
        )

        items = [
            self.serialize_favorite(document)
            for document in documents
        ]

        total_pages = (
            total + page_size - 1
        ) // page_size

        return {
            "items": items,
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": total_pages,
            "has_next": page < total_pages,
            "has_previous": page > 1,
        }

    async def get_favorite_ids(
        self,
        user_id,
        publication_ids,
    ):
        user_id = FavoriteRepository.validate_id(
            user_id
        )

        return (
            await self.favorite_repository
            .find_publication_ids(
                user_id,
                publication_ids,
            )
        )

    async def add_favorite(
        self,
        user_id,
        publication_id,
    ):
        user_id = FavoriteRepository.validate_id(
            user_id
        )

        publication_id = FavoriteRepository.validate_id(
            publication_id
        )

        existing = (
            await self.favorite_repository.find_item(
                user_id,
                publication_id,
            )
        )

        if existing is not None:
            return self.serialize_favorite(existing)

        await self.require_available_publication(
            user_id,
            publication_id,
        )

        document = (
            await self.favorite_repository.add_item(
                user_id,
                publication_id,
            )
        )

        return self.serialize_favorite(document)

    async def remove_favorite(
        self,
        user_id,
        publication_id,
    ):
        user_id = FavoriteRepository.validate_id(
            user_id
        )

        publication_id = FavoriteRepository.validate_id(
            publication_id
        )

        await self.favorite_repository.remove_item(
            user_id,
            publication_id,
        )

        return {
            "publication_id": publication_id,
            "favorite": False,
        }
