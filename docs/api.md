# API de FlyWise

La referencia interactiva está en `/api/docs` (Swagger UI), con cada operación, sus parámetros, ejemplos y códigos de respuesta. Este documento reúne lo que la referencia no explica bien en una línea: convenciones comunes, el acceso por roles y los flujos largos.

Swagger se publica también en producción, como decisión deliberada: la API pública es de solo lectura y las operaciones administrativas exigen token.

## Convenciones

- **Prefijo:** todas las rutas cuelgan de `/api` (por ejemplo, `GET /api/aeropuertos/buscar?q=EZE`).
- **Formato:** JSON en UTF-8. Fechas en ISO 8601 (UTC salvo que el campo diga otra cosa); períodos mensuales como `AAAA-MM`.
- **Coordenadas:** WGS 84 (SRID 4326), en grados decimales.
- **Paginación:** los listados paginados reciben `pagina` y `limite` (o `page` y `limit` en los más antiguos del catálogo) y devuelven `{ datos, total, pagina, limite }`.
- **Validación:** todo parámetro, consulta y cuerpo pasa por el `ValidationPipe` global. Un campo desconocido es un error (`forbidNonWhitelisted`), igual que un tipo o rango inválido.

### Tags de la referencia

| Tag | Acceso | Contenido |
| --- | --- | --- |
| Catálogo | Público | Aeropuertos, aerolíneas, países y rutas |
| Métricas OTP-15 | Público | Puntualidad, cancelaciones, demora, escalas y tendencia |
| Destinos | Público | Ficha turística, itinerario y precios orientativos |
| Autenticación | Público / sesión | Inicio y cierre de sesión, renovación, perfil |
| Usuarios | ADMIN | Alta y gestión de usuarios |
| Catálogo: administración | ADMIN u OPERATOR | Edición manual del catálogo |
| Ingesta | ADMIN (vuelos: también OPERATOR) | Servicios de carga, ejecuciones, monitoreo y métricas del sistema |
| Fuente: BTS, OAG, ANAC Argentina, ANAC Brasil, EUROCONTROL | ADMIN | Panel y cargas de cada fuente |
| Fuentes: correspondencias | ADMIN | Identificadores de OurAirports sin aeropuerto |
| Sistema | Público | Estado de PostgreSQL y Redis (`/api/salud`) |

## Errores

Todo error responde con el mismo cuerpo, que arma `FiltroExcepcionesHttp` (esquema `ErrorApiDto` en Swagger):

```json
{
  "statusCode": 400,
  "timestamp": "2026-12-12T15:04:05.000Z",
  "path": "/api/aeropuertos/cercanos?lat=abc",
  "error": "Bad Request",
  "message": ["Debe ser un número."],
  "errores": { "lat": ["Debe ser un número."] }
}
```

| Código | Cuándo |
| --- | --- |
| 400 | Parámetros o cuerpo inválidos. `errores` trae los mensajes de cada campo, incluidos los anidados. |
| 401 | Falta el token de acceso, es inválido o venció. |
| 403 | El rol no alcanza, o la petición de sesión no viene del origen permitido. |
| 404 | El recurso no existe (aeropuerto, ruta, ejecución…). |
| 409 | Conflicto de estado: hay otra carga activa de la misma fuente (`ejecucionId` la identifica), un código de aeropuerto ambiguo o un cambio de fuente sin autorizar. |
| 429 | Demasiados intentos de inicio de sesión o renovación (10 por minuto, por IP y ruta). |
| 503 | Una fuente externa no respondió (Wikivoyage, Travelpayouts) o `/api/salud` detectó PostgreSQL o Redis caídos. |

Los errores 5xx se registran en el log con su causa; el cuerpo nunca incluye trazas ni secretos.

## Autenticación y sesiones

La sesión combina dos credenciales:

1. **Token de acceso (JWT):** vence a los 15 minutos (`JWT_EXPIRES_IN`). Viaja en `Authorization: Bearer <token>`. En Swagger, «Authorize» recibe solo el token, sin el prefijo.
2. **Token de renovación:** cookie `refresh_token` (`HttpOnly`, `SameSite=Lax`, `Secure` en producción). Se guarda en Redis y rota en cada renovación.

| Paso | Operación |
| --- | --- |
| Iniciar sesión | `POST /api/autenticacion/iniciar-sesion` con `{ correo, password, remember }`. Devuelve `accessToken` y deja la cookie. Con `remember: true` la sesión dura hasta 7 días; sin él, hasta 24 horas (cookie de sesión del navegador). |
| Renovar | `POST /api/autenticacion/renovar`. Entrega un token nuevo y rota la cookie sin extender el vencimiento de la sesión. Reusar una cookie ya rotada revoca toda la sesión. |
| Restaurar | `GET /api/autenticacion/sesion`. Devuelve el usuario si la cookie sigue vigente (lo usa el frontend al recargar). |
| Cerrar sesión | `POST /api/autenticacion/cerrar-sesion`. Revoca la sesión y borra la cookie. |

Las operaciones que leen la cookie exigen el encabezado `X-FlyWise-Session: 1` y un `Origin` igual a `CORS_ORIGIN` o al propio host: así un sitio ajeno no puede usar la cookie del usuario (CSRF). Si no se cumplen, responden 403.

### Roles

| Rol | Puede |
| --- | --- |
| `ADMIN` | Todo: usuarios, cargas de datos, paneles de fuentes, monitoreo, catálogo. |
| `OPERATOR` | Editar el catálogo y consultar las operaciones cargadas. |

`RolesGuard` falla cerrado: una ruta protegida que no declara roles rechaza a todos.

## Monitoreo en vivo

`GET /api/etl/monitoreo/stream` es un flujo SSE (`text/event-stream`) solo para `ADMIN`.

- Cada 2 segundos emite un evento `instantanea` con `{ generadoEn, colas, ejecuciones }`:
  - `colas`: por cola de BullMQ, si está pausada y sus trabajos en espera, activos, completados, fallidos y demorados.
  - `ejecuciones`: las cargas pendientes o en curso, con `filasProcesadas`, `filasTotales` y `progresoPercent` (null mientras no se conoce el total).
- Si no puede leer el estado, emite un evento `error` con `{ mensaje }` y sigue intentando.
- Exige `Authorization: Bearer`. `EventSource` del navegador no permite encabezados, así que el cliente usa `fetch` y lee el cuerpo como stream.
- El servidor cierra el flujo cuando vence el token (o a los 15 minutos si el token no informa vencimiento): sin ese corte, un token vencido o un usuario degradado seguiría recibiendo datos. El cliente renueva el token y se reconecta.

## Métricas del sistema

`GET /api/administracion/estadisticas` (ADMIN) alimenta el panel de métricas:

- `totales`: vuelos, rutas, rutas con métrica OTP, aeropuertos, aerolíneas, países y métricas de ruta.
- `almacenamiento`: tamaño de la base (`pg_database_size`) y las tablas más pesadas (`pg_total_relation_size`). Es `null` si PostgreSQL no informa tamaños por permisos; el resto de la respuesta sigue siendo válido.
- `fuentes`: por proveedor, filas aportadas por las ejecuciones vigentes, último período publicado y última ejecución con su resultado.
- `latencias`: p50 y p95 en milisegundos por ruta plantilla (`GET /api/aeropuertos/por-codigo/:codigo`, no cada código), sobre las últimas 500 respuestas correctas de cada una, guardadas en Redis.

## Destinos

Las cuatro operaciones públicas de `/api/destinos` (búsqueda y destacadas, ficha, itinerario y precios) combinan fuentes externas. El criterio de cada bloque, las fuentes con su licencia y los tiempos de caché están en la [sección 4.5 del README](../README.md#45-módulo-turístico-destinos-por-ciudad). Lo que cambia la forma de usar la API:

- El código IATA puede ser cualquiera de la ciudad (EZE y AEP abren Buenos Aires). Responde 404 si no existe y 409 si es ambiguo.
- La ficha degrada por bloque: el que falla queda en `null` y se nombra en `errores`, sin convertir la respuesta en error.
- El itinerario y los precios sí responden 503 cuando su fuente no contesta, para no confundir una caída con «sin atracciones» o «sin precios».
- Los precios son orientativos (lo que vieron usuarios de Aviasales en los últimos días) y en USD. Sin `TRAVELPAYOUTS_TOKEN` responden `configurado: false`.

## Cargas de datos

Cada fuente tiene su panel bajo `/api/administracion/<fuente>` y, además, el núcleo genérico de `/api/etl`. Los detalles de cada fuente están en la [sección 4.3 del README](../README.md#43-centro-de-ingesta-y-monitoreo-etl-panel-de-administración); el ciclo común está en el [diagrama de carga y publicación](diagrams/04-carga-publicacion.mermaid).

- **Una carga activa por fuente.** Disparar otra responde 409 con el `ejecucionId` de la que está en curso. Un disparo programado que coincide con una carga activa queda registrado como omitido (`GET /api/etl/procesos/:id/disparos-omitidos`).
- **Idempotencia.** Reintentar una ejecución fallida (`POST …/ejecuciones/:id/reintentar`) abre un nuevo intento de la misma ejecución. Los vuelos se identifican por ejecución y registro de la fuente (clave única), así que repetir la lectura no los duplica.
- **Cambio de fuente.** Si un tramo ya tiene métrica publicada por otra fuente, la nueva no la reemplaza sin autorización explícita (`autorizarCambioFuente`). `GET /api/etl/procesos/:id/cambios-de-fuente` lista los tramos afectados. Ver [ADR 0004](decisiones/0004-publicacion-otp.md).
- **Prueba de conexión.** `POST /api/etl/procesos/probar` lee hasta cinco filas sin guardar nada. Responde 200 aunque la fuente falle: hay que mirar `success` en el cuerpo.
