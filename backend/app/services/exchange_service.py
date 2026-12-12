"""Servicio de publicaciones de intercambio."""

import inspect

from backend.app.services.notification_service import NotificationService
from datetime import datetime, timezone

from backend.app.repositories.clothing_repository import ClothingRepository
from backend.app.repositories.exchange_repository import ExchangeRepository
from backend.app.schemas.commerce import CommercePublicationData


class ExchangeService:
    """Lógica de negocio del mercado de intercambios."""

    def __init__(self, repository=None, clothing_repository=None):
        self.repository = repository if repository is not None else ExchangeRepository()
        self.clothing_repository = (
            clothing_repository
            if clothing_repository is not None
            else ClothingRepository()
        )

    @staticmethod
    def serialize(exchange: dict, clothing: dict | None = None) -> dict:
        """Convertir un documento MongoDB en una respuesta pública."""
        return {
            "id": str(exchange["_id"]),
            "owner_id": exchange["owner_id"],
            "clothing_id": exchange["clothing_id"],
            "title": exchange["title"],
            "description": exchange["description"],
            "status": exchange["status"],
            "mode": exchange.get("mode", "intercambio"),
            "price_cents": exchange.get("price_cents"),
            "condition": exchange.get("condition", "bueno"),
            "currency": "USD",
            "created_at": exchange["created_at"],
            "image_data": clothing.get("image_data") if clothing else None,
            "image_side": clothing.get("image_side") if clothing else None,
            "image_back": clothing.get("image_back") if clothing else None,
            "clothing_category": clothing.get("category") if clothing else None,
            "clothing_subcategory": clothing.get("subcategory") if clothing else None,
            "clothing_size": clothing.get("size") if clothing else None,
            "clothing_color": clothing.get("color") if clothing else None,
        }

    async def serialize_with_clothing(self, exchange: dict) -> dict:
        clothing = await self.clothing_repository.find_by_id_and_owner(
            exchange["clothing_id"],
            exchange["owner_id"],
        )
        return self.serialize(exchange, clothing)

    async def create(self, owner_id, data):
        from backend.app.database.mongodb import client
        from pymongo.errors import OperationFailure

        try:
            session = client.start_session()

            if inspect.isawaitable(session):
                session = await session

            async with session:
                transaction = session.start_transaction()

                if inspect.isawaitable(transaction):
                    transaction = await transaction

                async with transaction:
                    clothing = await self.clothing_repository.touch_by_owner(
                        data.clothing_id,
                        owner_id,
                        session=session,
                    )

                    if clothing is None:
                        raise ValueError(
                            "Prenda no encontrada"
                        )

                    sold = await self.repository.find_sold_by_clothing(
                        data.clothing_id,
                        owner_id,
                        session=session,
                    )

                    if sold is not None:
                        raise ValueError(
                            "No se puede volver a publicar una prenda vendida"
                        )

                    existing = await self.repository.find_active_by_clothing(
                        data.clothing_id,
                        owner_id,
                        session=session,
                    )

                    if existing is not None:
                        raise ValueError(
                            "La prenda ya tiene una publicacion activa"
                        )

                    document = {
                        **data.model_dump(),
                        "owner_id": owner_id,
                        "status": "disponible",
                        "commercial_version": 0,
                        "created_at": datetime.now(timezone.utc),
                    }

                    exchange = await self.repository.create(
                        document,
                        session=session,
                    )

        except OperationFailure as exc:
            if (
                exc.code == 112
                or exc.has_error_label(
                    "TransientTransactionError"
                )
            ):
                raise ValueError(
                    "La prenda ya tiene una operacion concurrente. "
                    "Intenta nuevamente."
                ) from exc

            raise

        return self.serialize(exchange, clothing)

    async def list_available(self):
        """Consultar las publicaciones disponibles."""
        exchanges = await self.repository.find_available()
        return [
            await self.serialize_with_clothing(item)
            for item in exchanges
        ]

    async def list_by_owner(self, owner_id: str):
        """Consultar las publicaciones del usuario."""
        exchanges = await self.repository.find_by_owner(owner_id)
        return [
            await self.serialize_with_clothing(item)
            for item in exchanges
        ]

    async def get_by_id(self, exchange_id: str):
        """Consultar una publicación por identificador."""
        exchange = await self.repository.find_by_id(exchange_id)
        return await self.serialize_with_clothing(exchange) if exchange else None

    async def delete(self, exchange_id: str, owner_id: str):
        """Eliminar únicamente publicaciones propias."""
        exchange = await self.repository.find_by_id(exchange_id)

        if exchange is None or exchange["owner_id"] != owner_id:
            return False

        if exchange["status"] != "disponible":
            raise ValueError(
                "No se puede eliminar una publicación reservada o intercambiada."
            )

        from backend.app.database.mongodb import client
        from backend.app.repositories.exchange_request_repository import (
            ExchangeRequestRepository,
        )

        request_repository = ExchangeRequestRepository()

        session = client.start_session()
        if inspect.isawaitable(session):
            session = await session
        async with session:
            transaction = session.start_transaction()
            if inspect.isawaitable(transaction):
                transaction = await transaction
            async with transaction:
                deleted = await self.repository.delete(
                    exchange_id, owner_id, session=session
                )

                if not deleted:
                    raise ValueError(
                        "La publicación ya no está disponible para eliminar."
                    )

                pending = await request_repository.find_for_notification(
                    exchange_id,
                    "pendiente",
                    session=session,
                )

                rejected_count = await request_repository.reject_pending_by_exchange(
                    exchange_id, session=session
                )

                if rejected_count != len(pending):
                    raise RuntimeError(
                        "Conflicto al cerrar solicitudes pendientes"
                    )

                for rejected in pending:
                    await NotificationService().emit(
                        user_id=rejected["requester_id"],
                        notification_type="exchange_request_rejected",
                        resource_id=str(rejected["_id"]),
                        session=session,
                    )

        return True

    async def update_status(self, exchange_id: str, owner_id: str, new_status: str):
        """Actualizar el estado de una publicación propia."""
        exchange = await self.repository.find_by_id(exchange_id)

        if exchange is None or exchange["owner_id"] != owner_id:
            return None

        if exchange["status"] != "reservado" or new_status != "intercambiado":
            raise ValueError(
                "Solo se puede finalizar una publicación que esté reservada."
            )

        from backend.app.database.mongodb import client
        from backend.app.repositories.exchange_request_repository import (
            ExchangeRequestRepository,
        )

        request_repository = ExchangeRequestRepository()

        session = client.start_session()

        if inspect.isawaitable(session):
            session = await session

        async with session:
            transaction = session.start_transaction()

            if inspect.isawaitable(transaction):
                transaction = await transaction

            async with transaction:
                exchange = await self.repository.complete_if_reserved(
                    exchange_id,
                    owner_id,
                    session=session,
                )

                if exchange is None:
                    raise ValueError(
                        "La publicacion ya no esta reservada."
                    )

                accepted = await request_repository.find_for_notification(
                    exchange_id,
                    "aceptada",
                    session=session,
                )

                if len(accepted) != 1:
                    raise ValueError(
                        "El intercambio requiere una solicitud aceptada."
                    )

                request = accepted[0]

                if (
                    request["owner_id"] != owner_id
                    or request["requester_id"] == owner_id
                ):
                    raise ValueError(
                        "Participantes del intercambio inconsistentes."
                    )

                for recipient_id in (
                    owner_id,
                    request["requester_id"],
                ):
                    await NotificationService().emit(
                        user_id=recipient_id,
                        notification_type="exchange_completed",
                        resource_id=exchange_id,
                        session=session,
                    )

        return await self.serialize_with_clothing(exchange) if exchange else None

    async def update(self, exchange_id: str, owner_id: str, data):
        """Editar el título y la descripción de una publicación propia."""
        changes = data.model_dump(exclude_unset=True)

        if any(
            value is None
            for key, value in changes.items()
            if key != "price_cents"
        ):
            raise ValueError("Los campos no pueden ser nulos")

        if "title" in changes:
            changes["title"] = changes["title"].strip()
            if not 5 <= len(changes["title"]) <= 120:
                raise ValueError("El título debe tener entre 5 y 120 caracteres")

        if "description" in changes:
            changes["description"] = changes["description"].strip()
            if not 10 <= len(changes["description"]) <= 500:
                raise ValueError("La descripción debe tener entre 10 y 500 caracteres")

        current = await self.repository.find_by_id(exchange_id)

        if current is None or current["owner_id"] != owner_id:
            return None

        if current["status"] != "disponible":
            raise ValueError(
                "No se puede editar una publicación reservada o intercambiada."
            )

        commercial_fields = {
            "mode",
            "price_cents",
            "condition",
        }

        if commercial_fields.intersection(changes):
            commercial_data = {
                "mode": current.get("mode", "intercambio"),
                "price_cents": current.get("price_cents"),
                "condition": current.get("condition", "bueno"),
            }

            commercial_data.update({
                key: value
                for key, value in changes.items()
                if key in commercial_fields
            })

            if commercial_data["mode"] == "intercambio":
                if changes.get("price_cents") is not None:
                    raise ValueError(
                        "Una publicacion de intercambio no puede tener precio"
                    )

                commercial_data["price_cents"] = None

            validated = CommercePublicationData(
                **commercial_data
            )

            changes.update(validated.model_dump())

        exchange = await self._update_commercial_transactionally(
            exchange_id=exchange_id,
            owner_id=owner_id,
            changes=changes,
            expected_version=current.get(
                "commercial_version", 0
            ),
        )

        if exchange is None:
            raise ValueError(
                "La publicación fue modificada. Actualiza los datos e intenta nuevamente."
            )

        return await self.serialize_with_clothing(exchange)


    async def _update_commercial_transactionally(
        self,
        exchange_id: str,
        owner_id: str,
        changes: dict,
        expected_version: int,
    ):
        from backend.app.database.mongodb import client
        from backend.app.repositories.exchange_request_repository import (
            ExchangeRequestRepository,
        )
        from pymongo.errors import OperationFailure

        request_repository = ExchangeRequestRepository()

        try:
            session = client.start_session()

            if inspect.isawaitable(session):
                session = await session

            async with session:
                transaction = session.start_transaction()

                if inspect.isawaitable(transaction):
                    transaction = await transaction

                async with transaction:
                    exchange = (
                        await self.repository.update_commercial_if_current(
                            exchange_id=exchange_id,
                            owner_id=owner_id,
                            changes=changes,
                            expected_version=expected_version,
                            session=session,
                        )
                    )

                    if exchange is None:
                        raise ValueError(
                            "La publicacion fue modificada. "
                            "Actualiza los datos e intenta nuevamente."
                        )

                    if exchange.get("mode", "intercambio") == "venta":
                        await request_repository.reject_pending_by_exchange(
                            exchange_id,
                            session=session,
                        )

                    return exchange

        except OperationFailure as exc:
            if (
                exc.code == 112
                or exc.has_error_label(
                    "TransientTransactionError"
                )
            ):
                raise ValueError(
                    "La publicacion fue modificada por otra operacion. "
                    "Intenta nuevamente."
                ) from exc

            raise
