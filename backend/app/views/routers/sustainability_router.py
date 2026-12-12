"""Protected personal sustainability endpoint."""

from typing import Annotated

from fastapi import APIRouter, Depends

from backend.app.core.dependencies import require_standard_user
from backend.app.controllers.sustainability_controller import (
    SustainabilityController,
)
from backend.app.schemas.sustainability import (
    SustainabilityResponse,
)


router = APIRouter(
    prefix="/sustainability",
    tags=["Sustainability"],
)


@router.get(
    "/me",
    response_model=SustainabilityResponse,
    summary="Consultar indicadores personales de sostenibilidad",
    responses={
        401: {"description": "Autenticacion requerida"},
        403: {"description": "Acceso exclusivo para USER"},
        503: {"description": "Servicio temporalmente no disponible"},
    },
)
async def get_my_sustainability(
    user_id: Annotated[str, Depends(require_standard_user)],
):
    controller = SustainabilityController()

    return await controller.get_statistics(user_id)
