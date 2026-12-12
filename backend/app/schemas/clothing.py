"""Esquemas de validación para prendas del armario virtual."""

from datetime import datetime
from typing import Literal

import base64
import binascii
import re

from pydantic import BaseModel, Field, field_validator

ClothingCategory = Literal[
    "camiseta",
    "pantalon",
    "vestido",
    "chaqueta",
    "calzado",
    "accesorio",
    "otro",
]




MAX_IMAGE_BYTES = 1024 * 1024

IMAGE_PATTERN = re.compile(
    r"data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)"
)


from io import BytesIO
from PIL import Image
import warnings


MAX_IMAGE_DIMENSION = 1200
MAX_IMAGE_PIXELS = 1200 * 1200


def validate_image_content(raw, expected_format):
    try:
        with warnings.catch_warnings():
            warnings.simplefilter(
                "error",
                Image.DecompressionBombWarning
            )

            with Image.open(BytesIO(raw)) as image:
                if image.format != expected_format:
                    raise ValueError("El formato de imagen no coincide")

                width, height = image.size

                if width <= 0 or height <= 0:
                    raise ValueError("Dimensiones de imagen invalidas")

                if (
                    width > MAX_IMAGE_DIMENSION
                    or height > MAX_IMAGE_DIMENSION
                    or width * height > MAX_IMAGE_PIXELS
                ):
                    raise ValueError("La imagen supera las dimensiones permitidas")

                if getattr(image, "is_animated", False):
                    raise ValueError("No se permiten imagenes animadas")

                image.verify()

            with Image.open(BytesIO(raw)) as image:
                image.load()

    except ValueError:
        raise
    except Exception as exc:
        raise ValueError(
            "La fotografia es invalida o esta danada"
        ) from exc


def validate_image_data(value):
    if value is None:
        return None

    match = IMAGE_PATTERN.fullmatch(value)

    if match is None:
        raise ValueError("Formato de fotografia no permitido")

    image_type, encoded = match.groups()

    try:
        raw = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise ValueError("Fotografia Base64 invalida") from exc

    if not raw:
        raise ValueError("La fotografia esta vacia")

    if len(raw) > MAX_IMAGE_BYTES:
        raise ValueError("La fotografia supera el limite de 1 MB")

    formats = {
        "jpeg": "JPEG",
        "png": "PNG",
        "webp": "WEBP",
    }

    validate_image_content(raw, formats[image_type])

    return value


class ClothingBase(BaseModel):
    """Datos para agregar una prenda al armario."""

    name: str = Field(min_length=2, max_length=100)
    category: ClothingCategory
    subcategory: Literal[
        "camisetas", "pantalones", "chaquetas",
        "vestidos", "calzado", "cadenas",
        "gorras", "relojes", "gafas", "otros"
    ] | None = None
    color: str = Field(min_length=2, max_length=50)
    size: str = Field(min_length=1, max_length=20)
    description: str | None = Field(default=None, max_length=500)
    image_data: str | None = Field(default=None, max_length=1400000)
    image_side: str | None = Field(default=None, max_length=1400000)
    image_back: str | None = Field(default=None, max_length=1400000)

class ClothingCreate(ClothingBase):
    """Datos para registrar una prenda."""

    @field_validator("image_data", "image_side", "image_back")
    @classmethod
    def check_image_data(cls, value):
        return validate_image_data(value)



class ClothingResponse(ClothingBase):
    """Datos públicos de una prenda registrada."""

    id: str
    owner_id: str
    created_at: datetime

class ClothingUpdate(BaseModel):
    """Datos permitidos para editar una prenda."""

    name: str | None = Field(default=None, min_length=2, max_length=100)
    category: ClothingCategory | None = None
    subcategory: Literal[
        "camisetas", "pantalones", "chaquetas",
        "vestidos", "calzado", "cadenas",
        "gorras", "relojes", "gafas", "otros"
    ] | None = None
    color: str | None = Field(default=None, min_length=2, max_length=50)
    size: str | None = Field(default=None, min_length=1, max_length=20)
    description: str | None = Field(default=None, max_length=500)
    image_data: str | None = Field(default=None, max_length=1400000)
    image_side: str | None = Field(default=None, max_length=1400000)
    image_back: str | None = Field(default=None, max_length=1400000)

    @field_validator("image_data", "image_side", "image_back")
    @classmethod
    def check_image_data(cls, value):
        return validate_image_data(value)

