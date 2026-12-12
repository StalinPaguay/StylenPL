"""Servicio de gestión del armario virtual."""

from datetime import datetime, timezone

from backend.app.repositories.clothing_repository import ClothingRepository
from backend.app.repositories.exchange_repository import ExchangeRepository


class ClothingService:
    """Lógica de negocio para las prendas de cada usuario."""

    def __init__(
        self,
        repository=None,
        exchange_repository=None,
    ):
        self.repository = repository if repository is not None else ClothingRepository()

        self.exchange_repository = (
            exchange_repository
            if exchange_repository is not None
            else ExchangeRepository()
        )

    async def ensure_clothing_is_editable(
        self,
        clothing_id: str,
        owner_id: str,
        session=None,
    ):
        publication = (
            await self.exchange_repository.find_linked_publication(
                clothing_id,
                owner_id,
                session=session,
            )
        )

        if publication is not None:
            status = publication["status"]

            if status == "disponible":
                raise ValueError(
                    "Retira la publicacion antes de modificar la prenda."
                )

            raise ValueError(
                "La prenda esta vinculada a una operacion "
                "reservada o finalizada."
            )


    @staticmethod
    def serialize(clothing: dict) -> dict:
        """Convertir un documento MongoDB en una respuesta pública."""
        return {
            "id": str(clothing["_id"]),
            "owner_id": clothing["owner_id"],
            "name": clothing["name"],
            "category": clothing["category"],
            "subcategory": clothing.get("subcategory"),
            "color": clothing["color"],
            "size": clothing["size"],
            "description": clothing.get("description"),
            "image_data": clothing.get("image_data"),
            "image_side": clothing.get("image_side"),
            "image_back": clothing.get("image_back"),
            "created_at": clothing["created_at"],
        }

    async def create(self, owner_id: str, data):
        """Agregar una prenda al armario del usuario."""
        document = {
            **data.model_dump(),
            "owner_id": owner_id,
            "created_at": datetime.now(timezone.utc),
        }
        clothing = await self.repository.create(document)
        return self.serialize(clothing)

    async def list_by_owner(self, owner_id: str):
        """Listar las prendas del usuario."""
        clothing = await self.repository.find_by_owner(owner_id)
        return [self.serialize(item) for item in clothing]

    async def get_by_id(self, clothing_id: str, owner_id: str):
        """Obtener una prenda únicamente si pertenece al usuario."""
        clothing = await self.repository.find_by_id_and_owner(clothing_id, owner_id)
        return self.serialize(clothing) if clothing else None

    async def delete(self, clothing_id: str, owner_id: str):

        return await self._mutate_clothing_transactionally(
            clothing_id,
            owner_id,
            operation="delete",
        )

    async def update(self, clothing_id: str, owner_id: str, data):
        """Editar una prenda perteneciente al usuario autenticado."""
        changes = data.model_dump(exclude_unset=True)

        # Los campos obligatorios no pueden quedar en null.
        required_fields = {"name", "category", "color", "size"}
        if any(changes.get(field) is None for field in required_fields & changes.keys()):
            raise ValueError("Los campos obligatorios no pueden ser nulos")

        clothing = await self._mutate_clothing_transactionally(
            clothing_id,
            owner_id,
            operation="update",
            changes=changes,
        )

        return self.serialize(clothing) if clothing else None


    async def _mutate_clothing_transactionally(
        self,
        clothing_id: str,
        owner_id: str,
        operation: str,
        changes=None,
    ):
        import inspect

        from pymongo.errors import OperationFailure
        from backend.app.database.mongodb import client

        if operation not in {"delete", "update"}:
            raise ValueError("Operacion no permitida")

        try:
            session = client.start_session()

            if inspect.isawaitable(session):
                session = await session

            async with session:
                transaction = session.start_transaction()

                if inspect.isawaitable(transaction):
                    transaction = await transaction

                async with transaction:
                    clothing = await self.repository.touch_by_owner(
                        clothing_id,
                        owner_id,
                        session=session,
                    )

                    if clothing is None:
                        return False if operation == "delete" else None

                    await self.ensure_clothing_is_editable(
                        clothing_id,
                        owner_id,
                        session=session,
                    )

                    if operation == "delete":
                        return await self.repository.delete(
                            clothing_id,
                            owner_id,
                            session=session,
                        )

                    return await self.repository.update(
                        clothing_id,
                        owner_id,
                        changes if changes is not None else {},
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
                    "La prenda esta vinculada a una operacion "
                    "concurrente. Intenta nuevamente."
                ) from exc

            raise
