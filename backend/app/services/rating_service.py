"""Business rules for ratings and reputation."""

import inspect
from contextlib import asynccontextmanager

from pymongo.errors import DuplicateKeyError
from pymongo.read_concern import ReadConcern
from pymongo.write_concern import WriteConcern

from backend.app.repositories.rating_repository import RatingRepository
from backend.app.repositories.order_repository import OrderRepository
from backend.app.repositories.exchange_repository import ExchangeRepository
from backend.app.repositories.exchange_request_repository import (
    ExchangeRequestRepository,
)
from backend.app.repositories.user_repository import UserRepository
from backend.app.services.notification_service import NotificationService

from backend.app.schemas.rating import (
    RatingCreate,
    RatingResponse,
    PublicRatingResponse,
    RatingPageResponse,
    PublicRatingPageResponse,
    RatingEligibilityResponse,
    ReputationResponse,
)


class RatingNotFoundError(LookupError):
    """Requested resource does not exist or is inaccessible."""


class RatingConflictError(ValueError):
    """The operation cannot be rated in its current state."""


class RatingService:
    """Authorize, create and retrieve verified ratings."""

    def __init__(
        self,
        rating_repository=None,
        order_repository=None,
        exchange_repository=None,
        request_repository=None,
        user_repository=None,
        notification_service=None,
    ):
        self.ratings = rating_repository or RatingRepository()
        self.orders = order_repository or OrderRepository()
        self.exchanges = exchange_repository or ExchangeRepository()
        self.requests = request_repository or ExchangeRequestRepository()
        self.users = user_repository or UserRepository()
        self.notifications = notification_service or NotificationService()

    @asynccontextmanager
    async def transaction(self):
        client = self.ratings.collection.database.client

        session = client.start_session()

        if inspect.isawaitable(session):
            session = await session

        async with session:
            transaction = session.start_transaction(
                read_concern=ReadConcern("snapshot"),
                write_concern=WriteConcern("majority"),
            )

            if inspect.isawaitable(transaction):
                transaction = await transaction

            async with transaction:
                yield session

    @staticmethod
    def serialize(document):
        return RatingResponse(
            id=str(document["_id"]),
            author_id=document["author_id"],
            recipient_id=document["recipient_id"],
            resource_type=document["resource_type"],
            resource_id=document["resource_id"],
            author_role=document["author_role"],
            score=document["score"],
            comment=document["comment"],
            status=document["status"],
            created_at=document["created_at"],
        )

    @classmethod
    def serialize_public(cls, document):
        rating = cls.serialize(document)

        if rating.status.value != "publicada":
            raise RatingNotFoundError(
                "Calificacion no disponible."
            )

        return PublicRatingResponse(
            id=rating.id,
            score=rating.score,
            comment=rating.comment,
            resource_type=rating.resource_type,
            created_at=rating.created_at,
        )

    @classmethod
    def serialize_page(
        cls,
        documents,
        total,
        page,
        page_size,
        public=False,
    ):
        total_pages = (
            total + page_size - 1
        ) // page_size

        serializer = (
            cls.serialize_public
            if public
            else cls.serialize
        )

        model = (
            PublicRatingPageResponse
            if public
            else RatingPageResponse
        )

        return model(
            items=[
                serializer(document)
                for document in documents
            ],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
            has_next=page < total_pages,
            has_previous=page > 1,
        )

    async def require_user(self, user_id):
        self.ratings.validate_id(user_id)

        user = await self.users.find_by_id(user_id)

        if (
            user is None
            or user.get("role") != "user"
            or user.get("is_active") is not True
        ):
            raise PermissionError(
                "Usuario no autorizado."
            )

    async def resolve_participants(
        self,
        user_id,
        resource_type,
        resource_id,
        session=None,
    ):
        self.ratings.validate_id(user_id)
        self.ratings.validate_id(resource_id)
        self.ratings.validate_resource(resource_type)

        if resource_type == "order":
            order = await self.orders.find_by_participant(
                resource_id,
                user_id,
                session=session,
            )

            if order is None:
                raise RatingNotFoundError(
                    "Pedido no encontrado."
                )

            buyer_id = order["buyer_id"]
            seller_id = order["seller_id"]

            if user_id == buyer_id:
                recipient_id = seller_id
                author_role = "comprador"

            elif user_id == seller_id:
                recipient_id = buyer_id
                author_role = "vendedor"

            else:
                raise RatingNotFoundError(
                    "Pedido no encontrado."
                )

            completed = (
                order.get("status") == "entregado"
                and order.get("payment_status") == "confirmado"
            )

            reason = (
                ""
                if completed
                else "El pedido debe estar entregado y pagado."
            )

        else:
            exchange = await self.exchanges.find_by_id(
                resource_id,
                session=session,
            )

            if exchange is None:
                raise RatingNotFoundError(
                    "Intercambio no encontrado."
                )

            owner_id = exchange["owner_id"]

            accepted = await self.requests.find_for_notification(
                resource_id,
                "aceptada",
                session=session,
            )

            if len(accepted) != 1:
                if user_id != owner_id:
                    raise RatingNotFoundError(
                        "Intercambio no encontrado."
                    )

                return (
                    None,
                    "propietario",
                    False,
                    "El intercambio requiere una solicitud aceptada.",
                )

            request = accepted[0]

            if request.get("owner_id") != owner_id:
                raise RuntimeError(
                    "Participantes de intercambio inconsistentes."
                )

            requester_id = request["requester_id"]

            if user_id == owner_id:
                recipient_id = requester_id
                author_role = "propietario"

            elif user_id == requester_id:
                recipient_id = owner_id
                author_role = "solicitante"

            else:
                raise RatingNotFoundError(
                    "Intercambio no encontrado."
                )

            completed = (
                exchange.get("status") == "intercambiado"
                and exchange.get("mode", "intercambio")
                in {"intercambio", "ambos"}
            )

            reason = (
                ""
                if completed
                else "El intercambio debe estar completado."
            )

        self.ratings.validate_id(recipient_id)

        if recipient_id == user_id:
            raise RatingConflictError(
                "No se permite autocalificacion."
            )

        return (
            recipient_id,
            author_role,
            completed,
            reason,
        )

    async def evaluate(
        self,
        user_id,
        resource_type,
        resource_id,
        session=None,
    ):
        (
            recipient_id,
            author_role,
            completed,
            reason,
        ) = await self.resolve_participants(
            user_id,
            resource_type,
            resource_id,
            session=session,
        )

        previous = await self.ratings.find_by_operation_author(
            resource_type,
            resource_id,
            user_id,
            session=session,
        )

        already_rated = previous is not None

        if already_rated:
            reason = "Ya calificaste esta operacion."

        eligible = (
            completed
            and not already_rated
            and recipient_id is not None
        )

        result = RatingEligibilityResponse(
            resource_type=resource_type,
            resource_id=resource_id,
            eligible=eligible,
            already_rated=already_rated,
            recipient_id=recipient_id,
            reason="" if eligible else reason,
        )

        return result, author_role

    async def get_eligibility(
        self,
        user_id,
        resource_type,
        resource_id,
    ):
        await self.require_user(user_id)

        async with self.transaction() as session:
            result, _ = await self.evaluate(
                user_id,
                resource_type,
                resource_id,
                session=session,
            )

        return result

    async def create_rating(self, user_id, payload):
        await self.require_user(user_id)

        if not isinstance(payload, RatingCreate):
            payload = RatingCreate.model_validate(payload)

        resource_type = payload.resource_type.value

        try:
            async with self.transaction() as session:
                eligibility, author_role = await self.evaluate(
                    user_id,
                    resource_type,
                    payload.resource_id,
                    session=session,
                )

                if not eligibility.eligible:
                    raise RatingConflictError(
                        eligibility.reason
                    )

                document = await self.ratings.create(
                    {
                        "author_id": user_id,
                        "recipient_id": eligibility.recipient_id,
                        "resource_type": resource_type,
                        "resource_id": payload.resource_id,
                        "author_role": author_role,
                        "score": payload.score,
                        "comment": payload.comment,
                    },
                    session=session,
                )

                result = self.serialize(document)

                await self.notifications.emit(
                    user_id=eligibility.recipient_id,
                    notification_type="rating_received",
                    resource_id=result.id,
                    session=session,
                )

        except DuplicateKeyError as exc:
            raise RatingConflictError(
                "Ya calificaste esta operacion."
            ) from exc

        return result

    async def list_received(
        self,
        user_id,
        page=1,
        page_size=20,
    ):
        await self.require_user(user_id)

        async with self.transaction() as session:
            documents, total = await self.ratings.list_received(
                user_id,
                page,
                page_size,
                session=session,
            )

            result = self.serialize_page(
                documents,
                total,
                page,
                page_size,
            )

        return result

    async def list_sent(
        self,
        user_id,
        page=1,
        page_size=20,
    ):
        await self.require_user(user_id)

        async with self.transaction() as session:
            documents, total = await self.ratings.list_sent(
                user_id,
                page,
                page_size,
                session=session,
            )

            result = self.serialize_page(
                documents,
                total,
                page,
                page_size,
            )

        return result

    async def require_public_profile(self, user_id):
        self.ratings.validate_id(user_id)

        user = await self.users.find_by_id(user_id)

        if (
            user is None
            or user.get("role") != "user"
            or user.get("is_active") is not True
        ):
            raise RatingNotFoundError(
                "Perfil no disponible."
            )

    async def list_public(
        self,
        user_id,
        page=1,
        page_size=20,
    ):
        await self.require_public_profile(user_id)

        async with self.transaction() as session:
            documents, total = await self.ratings.list_public(
                user_id,
                page,
                page_size,
                session=session,
            )

            result = self.serialize_page(
                documents,
                total,
                page,
                page_size,
                public=True,
            )

        return result

    async def get_reputation(self, user_id):
        await self.require_public_profile(user_id)

        data = await self.ratings.get_reputation(user_id)

        return ReputationResponse.model_validate(data)
