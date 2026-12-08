"""Logica comercial del carrito de StylenPL."""

from backend.app.repositories.cart_repository import CartRepository
from backend.app.repositories.exchange_repository import ExchangeRepository
from backend.app.repositories.clothing_repository import ClothingRepository

from backend.app.schemas.commerce import (
    CartItemResponse,
    CartResponse,
)


class CartService:

    def __init__(
        self,
        cart_repository=None,
        exchange_repository=None,
        clothing_repository=None,
    ):
        self.cart_repository = (
            cart_repository or CartRepository()
        )

        self.exchange_repository = (
            exchange_repository or ExchangeRepository()
        )

        self.clothing_repository = (
            clothing_repository or ClothingRepository()
        )

    @staticmethod
    def valid_price(value):
        return (
            type(value) is int
            and 1 <= value <= 1000000
        )


    async def _mutate_cart_transactionally(
        self,
        user_id,
        operation,
    ):
        """Serialize cart mutations for the same user."""
        import inspect

        from pymongo.errors import OperationFailure

        user_id = self.cart_repository.validate_id(
            user_id
        )

        client = (
            self.cart_repository.collection
            .database.client
        )

        try:
            session_context = client.start_session()

            if inspect.isawaitable(session_context):
                session_context = await session_context

            async with session_context as session:
                transaction = session.start_transaction()

                if inspect.isawaitable(transaction):
                    transaction = await transaction

                async with transaction:
                    await (
                        self.cart_repository.collection
                        .database["cart_guards"]
                        .update_one(
                            {"_id": user_id},
                            {"$inc": {"version": 1}},
                            upsert=True,
                            session=session,
                        )
                    )

                    return await operation(
                        user_id,
                        session,
                    )

        except OperationFailure as error:
            if (
                error.code in (11000, 112)
                or error.has_error_label(
                    "TransientTransactionError"
                )
            ):
                raise ValueError(
                    "El carrito tiene una operacion "
                    "simultanea. Intenta nuevamente."
                ) from error

            raise

    async def resolve_publication(
        self,
        publication_id,
        user_id,
        session=None,
    ):
        publication = await self.exchange_repository.find_by_id(
            publication_id,
            session=session,
        )

        if not publication:
            return None, None, False

        owner_id = publication.get("owner_id")
        clothing_id = publication.get("clothing_id")

        if not owner_id or not clothing_id:
            return publication, None, False

        if str(owner_id) == str(user_id):
            return publication, None, False

        if publication.get("status") != "disponible":
            return publication, None, False

        if publication.get("mode") not in {
            "venta",
            "ambos",
        }:
            return publication, None, False

        if not self.valid_price(
            publication.get("price_cents")
        ):
            return publication, None, False

        clothing = await self.clothing_repository.find_by_id_and_owner(
            clothing_id,
            owner_id,
            session=session,
        )

        return publication, clothing, bool(clothing)

    async def serialize_item(
        self,
        item,
        user_id,
        session=None,
    ):
        publication_id = item["publication_id"]

        publication, clothing, available = (
            await self.resolve_publication(
                publication_id,
                user_id,
                session=session,
            )
        )

        if not publication:
            return CartItemResponse(
                publication_id=publication_id,
                clothing_id=None,
                seller_id=None,
                title="Publicacion retirada",
                price_cents=None,
                available=False,
                image_data=None,
            )

        price = publication.get("price_cents")

        return CartItemResponse(
            publication_id=publication_id,
            clothing_id=publication.get("clothing_id"),
            seller_id=publication.get("owner_id"),
            title=publication.get(
                "title",
                "Prenda no disponible",
            ),
            price_cents=(
                price if self.valid_price(price)
                else None
            ),
            available=available,
            image_data=(
                clothing.get("image_data")
                if clothing else None
            ),
        )

    async def get_cart(
        self,
        user_id,
        session=None,
    ):
        user_id = self.cart_repository.validate_id(
            user_id
        )

        documents = await self.cart_repository.find_by_user(
            user_id,
            session=session,
        )

        items = []

        for document in documents:
            item = await self.serialize_item(
                document,
                user_id,
                session=session,
            )

            items.append(item)

        subtotal = sum(
            item.price_cents
            for item in items
            if item.available
            and item.price_cents is not None
        )

        return CartResponse(
            items=items,
            subtotal_cents=subtotal,
            currency="USD",
        )

    async def add_item(
        self,
        user_id,
        publication_id,
    ):
        from inspect import isawaitable

        from pymongo.errors import OperationFailure
        from backend.app.database.mongodb import client

        user_id = self.cart_repository.validate_id(
            user_id
        )

        publication_id = self.cart_repository.validate_id(
            publication_id
        )

        try:
            session = client.start_session()

            if isawaitable(session):
                session = await session

            async with session:
                transaction = session.start_transaction()

                if isawaitable(transaction):
                    transaction = await transaction

                async with transaction:

                    # Serializar modificaciones concurrentes
                    # del carrito de un mismo usuario.

                    await self.cart_repository.collection.database[
                        "cart_guards"
                    ].update_one(
                        {"_id": user_id},
                        {"$inc": {"version": 1}},
                        upsert=True,
                        session=session,
                    )

                    existing = await self.cart_repository.find_item(
                        user_id,
                        publication_id,
                        session=session,
                    )

                    if existing:
                        raise ValueError(
                            "La prenda ya esta en el carrito."
                        )

                    count = await self.cart_repository.count_by_user(
                        user_id,
                        session=session,
                    )

                    if count >= self.cart_repository.MAX_ITEMS:
                        raise ValueError(
                            "El carrito admite hasta 50 prendas."
                        )

                    publication, _, available = (
                        await self.resolve_publication(
                            publication_id,
                            user_id,
                            session=session,
                        )
                    )

                    if not publication:
                        raise ValueError(
                            "La publicacion no existe."
                        )

                    if str(publication.get("owner_id")) == user_id:
                        raise ValueError(
                            "No puedes comprar tus propias prendas."
                        )

                    if not available:
                        raise ValueError(
                            "La prenda no esta disponible para venta."
                        )

                    await self.cart_repository.add_item(
                        user_id,
                        publication_id,
                        session=session,
                    )

        except OperationFailure as error:
            if (
                error.code in {11000, 112}
                or error.has_error_label(
                    "TransientTransactionError"
                )
            ):
                raise ValueError(
                    "El carrito fue modificado simultaneamente. "
                    "Actualiza e intenta nuevamente."
                ) from error

            raise

        return await self.get_cart(user_id)

    async def remove_item(
        self,
        user_id: str,
        publication_id: str,
    ):
        publication_id = (
            self.cart_repository.validate_id(
                publication_id
            )
        )

        async def operation(owner_id, session):
            await self.cart_repository.remove_item(
                owner_id,
                publication_id,
                session=session,
            )

        await self._mutate_cart_transactionally(
            user_id,
            operation,
        )

        return await self.get_cart(user_id)

    async def clear_cart(
        self,
        user_id: str,
    ):
        async def operation(owner_id, session):
            await self.cart_repository.clear(
                owner_id,
                session=session,
            )

        await self._mutate_cart_transactionally(
            user_id,
            operation,
        )

        return await self.get_cart(user_id)
