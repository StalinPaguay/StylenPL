"""Pruebas unitarias del servicio del armario virtual."""

from unittest.mock import AsyncMock

import pytest

from backend.app.schemas.clothing import ClothingCreate
from backend.app.services.clothing_service import ClothingService


@pytest.mark.asyncio
async def test_create_clothing():
    repository = AsyncMock()

    async def save_clothing(document):
        return {"_id": "507f1f77bcf86cd799439011", **document}

    repository.create.side_effect = save_clothing
    service = ClothingService(repository=repository)

    data = ClothingCreate(
        name="Camiseta azul",
        category="camiseta",
        color="azul",
        size="M",
    )

    result = await service.create("usuario123", data)

    assert result["name"] == "Camiseta azul"
    assert result["owner_id"] == "usuario123"
    assert result["category"] == "camiseta"
    assert result["id"] == "507f1f77bcf86cd799439011"


@pytest.mark.asyncio
async def test_list_clothing_by_owner():
    repository = AsyncMock()
    repository.find_by_owner.return_value = []
    service = ClothingService(repository=repository)

    result = await service.list_by_owner("usuario123")

    assert result == []
    repository.find_by_owner.assert_awaited_once_with("usuario123")


@pytest.mark.asyncio
async def test_delete_clothing_by_owner(isolated_mongodb):
    repository = AsyncMock()
    exchange_repository = AsyncMock()

    repository.touch_by_owner.return_value = {
        "_id": "507f1f77bcf86cd799439011"
    }
    repository.delete.return_value = True
    exchange_repository.find_linked_publication.return_value = None

    service = ClothingService(
        repository=repository,
        exchange_repository=exchange_repository,
    )

    result = await service.delete("prenda123", "usuario123")

    assert result is True

    repository.touch_by_owner.assert_awaited_once_with(
        "prenda123", "usuario123", session=isolated_mongodb
    )

    exchange_repository.find_linked_publication.assert_awaited_once_with(
        "prenda123", "usuario123", session=isolated_mongodb
    )

    repository.delete.assert_awaited_once_with(
        "prenda123", "usuario123", session=isolated_mongodb
    )


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "status",
    ["disponible", "reservado", "vendido", "intercambiado"],
)
async def test_reject_delete_linked_clothing(status):
    repository = AsyncMock()
    exchange_repository = AsyncMock()

    repository.touch_by_owner.return_value = {
        "_id": "507f1f77bcf86cd799439011"
    }

    exchange_repository.find_linked_publication.return_value = {
        "status": status
    }

    service = ClothingService(
        repository=repository,
        exchange_repository=exchange_repository,
    )

    with pytest.raises(ValueError):
        await service.delete("prenda123", "usuario123")

    repository.delete.assert_not_awaited()


@pytest.mark.asyncio
async def test_reject_delete_missing_or_foreign_clothing():
    repository = AsyncMock()
    exchange_repository = AsyncMock()

    repository.touch_by_owner.return_value = None

    service = ClothingService(
        repository=repository,
        exchange_repository=exchange_repository,
    )

    result = await service.delete("prenda123", "usuario123")

    assert result is False
    repository.delete.assert_not_awaited()
    exchange_repository.find_linked_publication.assert_not_awaited()
