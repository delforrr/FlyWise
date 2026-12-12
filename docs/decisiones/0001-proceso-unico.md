# 0001. API y worker en un solo proceso en producción

**Estado:** aceptada.

## Contexto

El backend tiene dos responsabilidades con perfiles distintos:

- **API:** atiende HTTP (lecturas públicas del mapa y administración) y encola trabajos.
- **Worker:** ejecuta los procesadores de BullMQ (cargas de catálogos, BTS, OAG, ANAC, ANAC Brasil, EUROCONTROL, publicación OTP y calentamiento de caché), los crons, la siembra de servicios de sistema y la recuperación de ejecuciones al arrancar.

El código ya permite separarlas: `FLYWISE_ROL` vale `api`, `worker` o `todo`, y `main-worker.ts` arranca un contexto Nest sin HTTP. La separación es la arquitectura recomendada por RNF-04: una carga masiva no compite con las lecturas públicas.

La producción corre en una sola VM de 1 GB de RAM (Azure `Standard_B2ats_v2`) que además aloja PostgreSQL/PostGIS, Redis, Nuxt y Caddy. Cada proceso Node arrastra el runtime, Nest, Prisma y las dependencias de los adaptadores: un segundo proceso no entra en la memoria disponible sin que el sistema empiece a usar el swap.

## Decisión

En producción la API corre con `FLYWISE_ROL=todo`: un único proceso atiende HTTP y ejecuta los procesadores, con `NODE_OPTIONS=--max-old-space-size=320`. El modo `todo` también es el valor por defecto en desarrollo y en las e2e.

## Consecuencias

- **A favor:** entra en la VM, hay un solo contenedor que observar y no hace falta coordinar quién ejecuta los crons.
- **En contra:**
  - Durante una carga pesada (por ejemplo, el CSV mensual de BTS) las lecturas comparten el event loop con el procesamiento. Lo mitigan el procesamiento por streams en lotes de 1.000–5.000 filas, la concurrencia 1 de las colas y la caché de lecturas en Redis.
  - Un fallo de memoria en una carga tumba también la API. Docker la reinicia (`restart: unless-stopped`) y la recuperación al arrancar retoma la ejecución.
  - El límite de intentos de inicio de sesión vive en memoria del proceso: es correcto solo mientras haya una instancia.
- **Cómo revertirla:** con más memoria, agregar un servicio `worker` en `deploy/docker-compose.prod.yml` con la misma imagen y `command: ["npm", "run", "start:worker"]`, y pasar la API a `FLYWISE_ROL=api`. No hay cambios de código. Si además se escalan las instancias de la API, llevar el almacenamiento del límite de intentos a Redis.

## Dónde está en el código

- `backend/src/config/rol.ts`: lectura del rol.
- `deploy/docker-compose.prod.yml`: servicio `api` con `FLYWISE_ROL: todo`.
- README, «API y worker en procesos separados (RNF-04)».
