"""Punto de entrada de la API StyleInPL."""



from contextlib import asynccontextmanager



from fastapi import FastAPI



from backend.app.repositories.notification_repository import (

    NotificationRepository,

)

from backend.app.repositories.rating_repository import RatingRepository

from backend.app.views.routers.rating_router import router as rating_router



from backend.app.views.routers.notification_router import (

    router as notification_router,

)



from backend.app.repositories.exchange_repository import ExchangeRepository

from backend.app.repositories.cart_repository import CartRepository

from backend.app.repositories.order_repository import OrderRepository

from backend.app.repositories.payment_repository import PaymentRepository

from backend.app.repositories.checkout_repository import CheckoutRepository

from backend.app.repositories.checkout_resolution_repository import CheckoutResolutionRepository

from backend.app.repositories.favorite_repository import FavoriteRepository

from backend.app.repositories.exchange_request_repository import ExchangeRequestRepository



from backend.app.repositories.outfit_repository import OutfitRepository
from backend.app.views.routers.outfit_router import router as outfit_router

from backend.app.core.config import settings

from backend.app.views.routers.health import router as health_router

from backend.app.views.routers.auth import router as auth_router

from backend.app.views.routers.clothing import router as clothing_router

from backend.app.views.routers.exchange import router as exchange_router

from backend.app.views.routers.cart_router import router as cart_router

from backend.app.views.routers.checkout_router import router as checkout_router

from backend.app.views.routers.favorite_router import router as favorite_router

from backend.app.views.routers.order_router import router as order_router

from backend.app.views.routers.exchange_request import router as exchange_request_router

from backend.app.views.routers.admin import router as admin_router



from backend.app.views.routers.marketplace_router import router as marketplace_router


from backend.app.views.routers.sustainability_router import router as sustainability_router


@asynccontextmanager

async def lifespan(app: FastAPI):

    """Preparar los índices de MongoDB al iniciar la API."""

    await ExchangeRepository().ensure_indexes()

    await ExchangeRequestRepository().ensure_indexes()

    await CartRepository().ensure_indexes()

    await OrderRepository().ensure_indexes()

    await PaymentRepository().ensure_indexes()

    await CheckoutRepository().ensure_indexes()

    await CheckoutResolutionRepository().ensure_indexes()

    await FavoriteRepository().ensure_indexes()

    await NotificationRepository().ensure_indexes()

    await RatingRepository().ensure_indexes()
    await OutfitRepository().ensure_indexes()

    yield





app = FastAPI(

    lifespan=lifespan,

    title=settings.APP_NAME,

    description="API del armario virtual, Marketplace comercial y sistema de intercambio.",

    version=settings.APP_VERSION,

)



app.include_router(health_router)

app.include_router(auth_router)

app.include_router(clothing_router)
app.include_router(outfit_router)

app.include_router(exchange_router)

app.include_router(cart_router)

app.include_router(checkout_router)

app.include_router(favorite_router)

app.include_router(notification_router)

app.include_router(rating_router)
app.include_router(sustainability_router)

app.include_router(order_router)

app.include_router(exchange_request_router)

app.include_router(admin_router)





# Marketplace comercial

app.include_router(marketplace_router)
