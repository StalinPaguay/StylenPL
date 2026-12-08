"""Dependencia para proteger rutas mediante JWT."""

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import InvalidTokenError

from backend.app.core.security import decode_access_token
from backend.app.repositories.user_repository import UserRepository
from backend.app.schemas.user import UserRole

bearer_scheme = HTTPBearer()


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
) -> dict:
    """Validar el JWT y comprobar que la sesión siga vigente."""
    try:
        user_id, token_version = decode_access_token(
            credentials.credentials
        )

        if not user_id:
            raise InvalidTokenError("Token sin identificador")

    except (InvalidTokenError, ValueError, TypeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token inválido o expirado",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    user = await UserRepository().find_by_id(user_id)

    if (
        user is None
        or not user.get("is_active", False)
        or user.get("token_version", 0) != token_version
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="La sesión ya no es válida. Inicia sesión nuevamente.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    role = user.get("role", UserRole.USER.value)

    if role not in (UserRole.USER.value, UserRole.ADMIN.value):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Rol de usuario no autorizado.",
        )

    return {
        "id": str(user["_id"]),
        "role": role,
    }


async def get_current_user_id(
    user: dict = Depends(get_current_user),
) -> str:
    """Obtener el identificador de la cuenta autenticada."""
    return user["id"]


async def require_admin(
    user: dict = Depends(get_current_user),
) -> str:
    """Permitir acceso exclusivamente a administradores."""
    if user["role"] != UserRole.ADMIN.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Se requieren permisos de administrador.",
        )

    return user["id"]


async def require_standard_user(
    user: dict = Depends(get_current_user),
) -> str:
    """Permitir acceso exclusivamente a usuarios estandar."""
    if user["role"] != UserRole.USER.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Esta operaci\u00f3n requiere una cuenta de usuario.",
        )

    return user["id"]
