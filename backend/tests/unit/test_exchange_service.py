"""Pruebas unitarias del servicio de intercambios."""

from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, call

import pytest
from bson import ObjectId

from backend.app.schemas.exchange import ExchangeCreate
from backend.app.services.exchange_service import ExchangeService


@pytest.fixture
def service(monkeypatch):
    repository = AsyncMock()
    clothing_repository = AsyncMock()

    repository.find_sold_by_clothing.return_value = None
    repository.find_active_by_clothing.return_value = None
    clothing_repository.touch_by_owner.return_value = None
    clothing_repository.find_by_id_and_owner.return_value = None

    from backend.app.repositories.exchange_request_repository import (
        ExchangeRequestRepository,
    )
    from backend.app.services.notification_service import (
        NotificationService,
    )

    monkeypatch.setattr(
        ExchangeRequestRepository,
        "find_for_notification",
        AsyncMock(return_value=[]),
    )

    monkeypatch.setattr(
        ExchangeRequestRepository,
        "reject_pending_by_exchange",
        AsyncMock(return_value=0),
    )

    monkeypatch.setattr(
        NotificationService,
        "emit",
        AsyncMock(),
    )

    return ExchangeService(
        repository=repository,
        clothing_repository=clothing_repository,
    )


@pytest.mark.asyncio
async def test_create_exchange_with_own_clothing(service):
    clothing_id = str(ObjectId())
    owner_id = str(ObjectId())
    data = ExchangeCreate(
        clothing_id=clothing_id,
        title="Chaqueta para intercambio",
        description="Chaqueta en excelente estado.",
    )

    service.clothing_repository.touch_by_owner.return_value = {
        "_id": ObjectId(clothing_id)
    }

    async def save(document, session=None):
        return {"_id": ObjectId(), **document}

    service.repository.find_active_by_clothing.return_value = None
    service.repository.create.side_effect = save

    result = await service.create(owner_id, data)

    assert result["owner_id"] == owner_id
    assert result["status"] == "disponible"
    assert result["clothing_id"] == clothing_id


@pytest.mark.asyncio
async def test_reject_exchange_of_another_users_clothing(service):
    data = ExchangeCreate(
        clothing_id=str(ObjectId()),
        title="Prenda para intercambio",
        description="Prenda en excelente estado.",
    )
    service.clothing_repository.touch_by_owner.return_value = None

    with pytest.raises(ValueError):
        await service.create(str(ObjectId()), data)

    service.repository.create.assert_not_awaited()


@pytest.mark.asyncio
async def test_list_available_exchanges(service):
    service.repository.find_available.return_value = [
        {
            "_id": ObjectId(),
            "owner_id": str(ObjectId()),
            "clothing_id": str(ObjectId()),
            "title": "Chaqueta disponible",
            "description": "Chaqueta en excelente estado.",
            "status": "disponible",
            "created_at": datetime.now(timezone.utc),
        }
    ]

    result = await service.list_available()

    assert len(result) == 1
    assert result[0]["status"] == "disponible"


@pytest.mark.asyncio
async def test_delete_own_exchange(service, isolated_mongodb):
    from backend.app.repositories.exchange_request_repository import (
        ExchangeRequestRepository,
    )
    from backend.app.services.notification_service import (
        NotificationService,
    )

    exchange_id = str(ObjectId())
    owner_id = str(ObjectId())
    requester_id = str(ObjectId())
    request_id = ObjectId()

    service.repository.find_by_id.return_value = {
        "_id": ObjectId(exchange_id),
        "owner_id": owner_id,
        "status": "disponible",
    }

    service.repository.delete.return_value = True

    ExchangeRequestRepository.find_for_notification.return_value = [
        {
            "_id": request_id,
            "requester_id": requester_id,
        }
    ]

    ExchangeRequestRepository.reject_pending_by_exchange.return_value = 1

    result = await service.delete(exchange_id, owner_id)

    assert result is True

    service.repository.delete.assert_awaited_once_with(
        exchange_id, owner_id, session=isolated_mongodb
    )

    ExchangeRequestRepository.find_for_notification.assert_awaited_once_with(
        exchange_id, "pendiente", session=isolated_mongodb
    )

    ExchangeRequestRepository.reject_pending_by_exchange.assert_awaited_once_with(
        exchange_id, session=isolated_mongodb
    )

    NotificationService.emit.assert_awaited_once_with(
        user_id=requester_id,
        notification_type="exchange_request_rejected",
        resource_id=str(request_id),
        session=isolated_mongodb,
    )


@pytest.mark.asyncio
async def test_reject_duplicate_active_exchange(service):
    clothing_id = str(ObjectId())
    owner_id = str(ObjectId())

    data = ExchangeCreate(
        clothing_id=clothing_id,
        title="Chaqueta para intercambio",
        description="Chaqueta en excelente estado.",
    )

    service.clothing_repository.touch_by_owner.return_value = {
        "_id": ObjectId(clothing_id)
    }

    service.repository.find_active_by_clothing.return_value = {
        "_id": ObjectId(),
        "clothing_id": clothing_id,
        "owner_id": owner_id,
        "status": "disponible",
    }

    with pytest.raises(ValueError, match="ya tiene una"):
        await service.create(owner_id, data)

    service.repository.create.assert_not_awaited()


@pytest.mark.asyncio
async def test_update_exchange_status(service, isolated_mongodb):
    from backend.app.repositories.exchange_request_repository import (
        ExchangeRequestRepository,
    )
    from backend.app.services.notification_service import (
        NotificationService,
    )
    exchange_id = str(ObjectId())
    owner_id = str(ObjectId())
    clothing_id = str(ObjectId())

    reserved_exchange = {
        "_id": ObjectId(exchange_id),
        "owner_id": owner_id,
        "clothing_id": clothing_id,
        "title": "Chaqueta para intercambio",
        "description": "Chaqueta en excelente estado.",
        "status": "reservado",
        "created_at": datetime.now(timezone.utc),
    }

    requester_id = str(ObjectId())

    ExchangeRequestRepository.find_for_notification.return_value = [
        {
            "_id": ObjectId(),
            "owner_id": owner_id,
            "requester_id": requester_id,
        }
    ]

    service.repository.find_by_id.return_value = reserved_exchange
    service.repository.complete_if_reserved.return_value = {
        **reserved_exchange,
        "status": "intercambiado",
    }

    result = await service.update_status(
        exchange_id, owner_id, "intercambiado"
    )

    assert result["id"] == exchange_id
    assert result["status"] == "intercambiado"

    service.repository.complete_if_reserved.assert_awaited_once_with(
        exchange_id, owner_id, session=isolated_mongodb
    )

    ExchangeRequestRepository.find_for_notification.assert_awaited_once_with(
        exchange_id, "aceptada", session=isolated_mongodb
    )

    assert NotificationService.emit.await_count == 2

    NotificationService.emit.assert_has_awaits([
        call(
            user_id=owner_id,
            notification_type="exchange_completed",
            resource_id=exchange_id,
            session=isolated_mongodb,
        ),
        call(
            user_id=requester_id,
            notification_type="exchange_completed",
            resource_id=exchange_id,
            session=isolated_mongodb,
        ),
    ])

@pytest.mark.asyncio
async def test_update_status_of_nonexistent_exchange(service):
    exchange_id = str(ObjectId())
    owner_id = str(ObjectId())

    service.repository.find_by_id.return_value = None

    result = await service.update_status(
        exchange_id, owner_id, "intercambiado"
    )

    assert result is None
    service.repository.find_by_id.assert_awaited_once_with(exchange_id)
    service.repository.complete_if_reserved.assert_not_awaited()


@pytest.mark.asyncio
async def test_update_status_rejects_invalid_transition(service):
    exchange_id = str(ObjectId())
    owner_id = str(ObjectId())

    service.repository.find_by_id.return_value = {
        "_id": ObjectId(exchange_id),
        "owner_id": owner_id,
        "status": "disponible",
    }

    with pytest.raises(ValueError, match="Solo se puede finalizar"):
        await service.update_status(
            exchange_id, owner_id, "intercambiado"
        )

    service.repository.complete_if_reserved.assert_not_awaited()

@pytest.mark.asyncio
async def test_update_status_does_not_modify_other_users_exchange(service):
    exchange_id = str(ObjectId())
    actual_owner_id = str(ObjectId())
    other_user_id = str(ObjectId())

    service.repository.find_by_id.return_value = {
        "_id": ObjectId(exchange_id),
        "owner_id": actual_owner_id,
        "status": "reservado",
    }

    result = await service.update_status(
        exchange_id, other_user_id, "intercambiado"
    )

    assert result is None
    service.repository.find_by_id.assert_awaited_once_with(exchange_id)
    service.repository.complete_if_reserved.assert_not_awaited()


@pytest.mark.asyncio
async def test_reject_republication_of_sold_clothing(service):
    clothing_id = str(ObjectId())
    owner_id = str(ObjectId())

    data = ExchangeCreate(
        clothing_id=clothing_id,
        title="Chaqueta para intercambio",
        description="Chaqueta en excelente estado.",
    )

    service.clothing_repository.touch_by_owner.return_value = {
        "_id": ObjectId(clothing_id)
    }

    service.repository.find_sold_by_clothing.return_value = {
        "status": "vendido"
    }

    with pytest.raises(ValueError, match="prenda vendida"):
        await service.create(owner_id, data)

    service.repository.create.assert_not_awaited()
    service.repository.find_active_by_clothing.assert_not_awaited()


@pytest.mark.asyncio
async def test_reject_completion_without_accepted_request(service):
    from backend.app.services.notification_service import (
        NotificationService,
    )

    exchange_id = str(ObjectId())
    owner_id = str(ObjectId())

    service.repository.find_by_id.return_value = {
        "_id": ObjectId(exchange_id),
        "owner_id": owner_id,
        "status": "reservado",
    }

    service.repository.complete_if_reserved.return_value = {
        "_id": ObjectId(exchange_id),
        "owner_id": owner_id,
        "status": "intercambiado",
    }

    with pytest.raises(ValueError, match="solicitud aceptada"):
        await service.update_status(
            exchange_id, owner_id, "intercambiado"
        )

    NotificationService.emit.assert_not_awaited()
