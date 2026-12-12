"""Transactional checkout reconciliation service."""

import inspect

from bson import ObjectId

from backend.app.services.checkout_service import CheckoutService

from backend.app.schemas.checkout_resolution import (
    CheckoutResolutionAction,
    CheckoutResolutionRequest,
    CheckoutResolutionResponse,
    CheckoutResolutionStatus,
)
from pymongo.write_concern import WriteConcern


class CheckoutResolutionService:
    """Recover or cancel unresolved checkout operations."""

    def __init__(self, checkout_service=None):
        self.checkout_service = (
            checkout_service
            if checkout_service is not None
            else CheckoutService()
        )

        self.repository = (
            self.checkout_service.resolution_repository
        )

    @staticmethod
    def normalize_buyer_id(buyer_id):
        if (
            not isinstance(buyer_id, str)
            or not ObjectId.is_valid(buyer_id)
        ):
            raise ValueError("Identificador invalido.")

        return str(ObjectId(buyer_id))

    @staticmethod
    def confirmed_response(data, fingerprint, checkout):
        return CheckoutResolutionResponse(
            idempotency_key=data.idempotency_key,
            request_fingerprint=fingerprint,
            status=CheckoutResolutionStatus.CONFIRMED,
            checkout=checkout,
        )

    @staticmethod
    def cancelled_response(data, fingerprint, record):
        if record.request_fingerprint != fingerprint:
            raise ValueError(
                "La clave pertenece a otra solicitud."
            )

        return CheckoutResolutionResponse(
            idempotency_key=data.idempotency_key,
            request_fingerprint=fingerprint,
            status=CheckoutResolutionStatus.CANCELLED,
            cancelled_at=record.cancelled_at,
        )

    @staticmethod
    def unresolved_response(data, fingerprint):
        return CheckoutResolutionResponse(
            idempotency_key=data.idempotency_key,
            request_fingerprint=fingerprint,
            status=CheckoutResolutionStatus.UNRESOLVED,
        )

    async def resolve_in_transaction(
        self,
        buyer_id,
        request,
        fingerprint,
        session,
    ):
        if (
            session is None
            or not session.in_transaction
        ):
            raise RuntimeError(
                "La resolucion requiere una transaccion activa."
            )

        await self.checkout_service.acquire_cart_guard(
            buyer_id,
            session,
        )

        data = request.checkout

        checkout = await (
            self.checkout_service.resolve_existing_checkout(
                buyer_id,
                data,
                fingerprint,
                session=session,
            )
        )

        cancellation = await self.repository.find_by_key(
            buyer_id,
            data.idempotency_key,
            session=session,
        )

        if (
            checkout is not None
            and cancellation is not None
        ):
            raise RuntimeError(
                "Estado comercial inconsistente."
            )

        if checkout is not None:
            return self.confirmed_response(
                data,
                fingerprint,
                checkout,
            )

        if cancellation is not None:
            return self.cancelled_response(
                data,
                fingerprint,
                cancellation,
            )

        if request.action == CheckoutResolutionAction.CONSULT:
            return self.unresolved_response(
                data,
                fingerprint,
            )

        if request.action != CheckoutResolutionAction.CANCEL:
            raise ValueError(
                "Accion de resolucion invalida."
            )

        cancellation = await (
            self.repository.create_cancellation(
                buyer_id=buyer_id,
                idempotency_key=data.idempotency_key,
                request_fingerprint=fingerprint,
                session=session,
            )
        )

        return self.cancelled_response(
            data,
            fingerprint,
            cancellation,
        )

    async def resolve(
        self,
        buyer_id: str,
        request: CheckoutResolutionRequest,
    ) -> CheckoutResolutionResponse:
        buyer_id = self.normalize_buyer_id(
            buyer_id
        )

        if not isinstance(
            request,
            CheckoutResolutionRequest,
        ):
            raise ValueError(
                "Solicitud de resolucion invalida."
            )

        fingerprint = (
            self.checkout_service.build_fingerprint(
                request.checkout
            )
        )

        # Access the existing client only to create sessions.
        client = self.checkout_service.checkout_repository.collection.database.client

        session_context = client.start_session()

        if inspect.isawaitable(session_context):
            session_context = await session_context

        async with session_context as session:
            transaction = session.start_transaction(write_concern=WriteConcern("majority"))

            if inspect.isawaitable(transaction):
                transaction = await transaction

            async with transaction:
                result = await self.resolve_in_transaction(
                    buyer_id,
                    request,
                    fingerprint,
                    session,
                )

        return result
