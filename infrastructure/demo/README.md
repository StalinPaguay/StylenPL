# StylenPL - Datos de demostracion

## Requisitos

- Git
- Docker Desktop iniciado
- Docker Compose v2

## 1. Preparar el entorno

Desde la carpeta raiz de StylenPL, copiar .env.example a .env
si todavia no existe.

Configurar las variables requeridas y una JWT_SECRET_KEY
propia y segura. No compartir el archivo .env.

## 2. Crear el volumen de MongoDB

docker volume create stylenpl_mongodb_data

## 3. Primera instalacion con datos de demostracion

docker compose --env-file .env -p stylenpl -f infrastructure/compose.yaml -f infrastructure/compose.local.yaml --profile demo up -d --build

## 4. Comprobar la inicializacion

docker compose --env-file .env -p stylenpl -f infrastructure/compose.yaml -f infrastructure/compose.local.yaml --profile demo logs demo-init

Resultado esperado en una base de datos vacia:

- 3 usuarios creados.
- 30 prendas creadas.
- 30 publicaciones creadas.
- INICIALIZACION COMPLETADA.

## 5. Acceso a la aplicacion

Frontend: http://127.0.0.1:5173/
Backend: http://127.0.0.1:8000/docs

Usuarios de demostracion:

- sofia.demo@example.com
- mateo.demo@example.com
- valentina.demo@example.com

Contrasena comun de demostracion:

DemoStylenPL_2026!

Estas cuentas son exclusivamente para desarrollo local.

## 6. Contenido del catalogo

- 30 prendas con fotografias WebP de demostracion.
- 5 camisetas y blusas.
- 4 pantalones.
- 3 vestidos.
- 4 chaquetas y abrigos.
- 4 pares de calzado.
- 5 accesorios.
- 5 prendas de otras categorias.

Modalidades:

- 16 publicaciones de venta.
- 9 publicaciones de venta e intercambio.
- 5 publicaciones de intercambio.

Las fotografias son recursos sinteticos de demostracion.
Los precios son simulados.

## 7. Inicio normal del proyecto

docker compose --env-file .env -p stylenpl -f infrastructure/compose.yaml -f infrastructure/compose.local.yaml up -d

No es necesario activar el perfil demo en cada inicio.

## 8. Detener el proyecto

docker compose --env-file .env -p stylenpl -f infrastructure/compose.yaml -f infrastructure/compose.local.yaml --profile demo down

## Consideraciones

- Los datos se almacenan en el volumen persistente de MongoDB.
- No es necesario copiar la base de datos de otro computador.
- Las imagenes y el catalogo forman parte del repositorio.
- El script reconoce las prendas existentes mediante identificadores.
- Una nueva ejecucion puede recrear prendas eliminadas.
- No ejecutar el perfil demo en produccion.
- No eliminar el volumen de MongoDB si se desean conservar los datos.
