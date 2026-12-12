import os
import json
import time
import base64
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from collections import Counter

BASE = os.environ.get(
    "DEMO_API_URL", "http://127.0.0.1:8000"
).rstrip("/")

ROOT = Path(__file__).resolve().parent

PASSWORD = os.environ.get(
    "DEMO_USER_PASSWORD", "DemoStylenPL_2026!"
)

USERS = [
    ("Sofia Martinez", "sofia.demo@example.com"),
    ("Mateo Rodriguez", "mateo.demo@example.com"),
    ("Valentina Torres", "valentina.demo@example.com"),
]

def request(path, method="GET", data=None, token=None):
    headers = {"Content-Type": "application/json"}

    if token:
        headers["Authorization"] = f"Bearer {token}"

    body = json.dumps(data).encode("utf-8") if data is not None else None

    req = Request(
        BASE + path,
        data=body,
        headers=headers,
        method=method
    )

    with urlopen(req, timeout=60) as response:
        raw = response.read()
        return json.loads(raw) if raw else None

def wait_backend():
    for attempt in range(60):
        try:
            request("/openapi.json")
            print("BACKEND DISPONIBLE")
            return
        except (HTTPError, URLError, TimeoutError):
            time.sleep(2)

    raise RuntimeError("Backend no disponible")

def authenticate(name, email):
    credentials = {
        "email": email,
        "password": PASSWORD
    }

    try:
        result = request("/auth/login", "POST", credentials)

    except HTTPError as error:
        if error.code not in (400, 401, 404):
            raise

        try:
            request(
                "/auth/register",
                "POST",
                {"name": name, **credentials}
            )
            print(f"USUARIO CREADO: {email}")

        except HTTPError as register_error:
            raise RuntimeError(
                f"No se pudo registrar {email}. "
                f"HTTP {register_error.code}. "
                "No se modificaran contrasenas existentes."
            ) from register_error

        result = request("/auth/login", "POST", credentials)

    token = result["access_token"]
    profile = request("/auth/me", token=token)

    if profile.get("role") != "user":
        raise RuntimeError("La cuenta demo no tiene rol user")

    if profile.get("email", "").lower() != email.lower():
        raise RuntimeError("Cuenta demo incorrecta")

    print(f"USUARIO VERIFICADO: {email}")

    return token

def load_catalog():
    catalog = json.loads(
        (ROOT / "catalog.json").read_text(encoding="utf-8-sig")
    )

    expected = {f"V2-{i:03d}" for i in range(1, 31)}

    if len(catalog) != 30:
        raise RuntimeError("El catalogo debe contener 30 prendas")

    if {item["demo_id"] for item in catalog} != expected:
        raise RuntimeError("Identificadores incorrectos")

    for item in catalog:
        image = ROOT / "images" / f'{item["demo_id"]}.webp'

        if item["image"] != f'images/{item["demo_id"]}.webp':
            raise RuntimeError("Ruta de imagen incorrecta")

        if not image.is_file():
            raise RuntimeError(f"Falta imagen: {image.name}")

        if image.stat().st_size > 80 * 1024:
            raise RuntimeError(f"Imagen demasiado pesada: {image.name}")

        if item["owner_index"] not in (0, 1, 2):
            raise RuntimeError("Propietario incorrecto")

    return catalog

def main():
    catalog = load_catalog()
    wait_backend()

    stats = Counter()

    for index, (name, email) in enumerate(USERS):
        token = authenticate(name, email)

        clothing = request("/clothing/", token=token)
        publications = request("/exchanges/mine", token=token)

        if not isinstance(clothing, list):
            raise RuntimeError("Respuesta de prendas incorrecta")

        if not isinstance(publications, list):
            raise RuntimeError("Respuesta de publicaciones incorrecta")

        for item in catalog:
            if item["owner_index"] != index:
                continue

            demo_id = item["demo_id"]
            marker = f"[{demo_id}]"
            description = f'{item["description"]} {marker}'

            matches = [
                row for row in clothing
                if marker in (row.get("description") or "")
            ]

            if len(matches) > 1:
                raise RuntimeError(f"Prenda duplicada: {demo_id}")

            if matches:
                garment = matches[0]
                stats["prendas_existentes"] += 1
            else:
                image = (ROOT / item["image"]).read_bytes()

                image_data = (
                    "data:image/webp;base64,"
                    + base64.b64encode(image).decode("ascii")
                )

                payload = {
                    key: item[key]
                    for key in (
                        "name", "category", "subcategory",
                        "color", "size"
                    )
                }

                payload["description"] = description
                payload["image_data"] = image_data

                garment = request(
                    "/clothing/",
                    "POST",
                    payload,
                    token
                )

                clothing.append(garment)
                stats["prendas_creadas"] += 1

            existing = [
                row for row in publications
                if row.get("clothing_id") == garment["id"]
            ]

            if existing:
                stats["publicaciones_existentes"] += 1
                print(f"YA REGISTRADO: {demo_id}")
                continue

            payload = {
                "clothing_id": garment["id"],
                "title": item["name"],
                "description": description,
                "mode": item["mode"],
                "price_cents": item["price_cents"],
                "condition": item["condition"]
            }

            publication = request(
                "/exchanges/",
                "POST",
                payload,
                token
            )

            publications.append(publication)
            stats["publicaciones_creadas"] += 1

            print(f"PUBLICADO: {demo_id} - {item['name']}")

    print("\n===== RESULTADO =====")

    for key, value in stats.items():
        print(f"{key}: {value}")

    print("INICIALIZACION COMPLETADA")

if __name__ == "__main__":
    main()
