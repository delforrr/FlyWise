# Redis y BullMQ: baseline y operación (T17)

Medido el 2026-11-29 en el entorno local de desarrollo (Docker, `redis:7-alpine`), con datos sintéticos.
Reproducible con `npm --prefix backend run test:e2e -- test/redis-operacion` (requiere `docker compose up -d`).

## Estado antes del cambio

| Aspecto | Valor |
| --- | --- |
| `maxmemory` | `0` (sin tope) |
| `maxmemory-policy` | `noeviction` (valor por defecto, no declarado) |
| Instancia | única: BullMQ (colas `etl`, `oag`, `bts`, `eurocontrol`, `metrics`, `actividad`), sesiones de refresh, lista de revocación de tokens y cuota OAG |
| Retención de jobs | literales dispersos en 7 archivos: 100 completos/fallidos por ejecución, 10 en barridos y crons |
| Cierre | `enableShutdownHooks()` activo; el cliente de sesiones se cortaba con `disconnect()` sin vaciar comandos |

## Cambios

- `docker-compose.yml`: `--maxmemory 256mb --maxmemory-policy noeviction` y healthcheck. Al llegar al tope Redis rechaza escrituras (error visible) en lugar de expulsar colas o sesiones.
- `backend/src/redis/redis.config.ts`: destino Redis único (`destinoRedis`) para BullMQ y el cliente directo, y políticas de retención con nombre (`RETENCION_TRABAJO` = 100, `RETENCION_PERIODICA` = 10, `RETENCION_OAG` = 5).
- El cliente de sesiones cierra con `quit()` (vacía comandos pendientes) y recurre a `disconnect()` solo si falla.
- Se eliminó `RedisService.del`, sin consumidores.
- No se cambió la concurrencia (1 por cola) ni se introdujo cluster.

## Aplicar y revertir

Aplicar: `docker compose up -d redis` recrea el contenedor; el volumen `redisdata` se conserva. Revertir: quitar `command` del servicio y repetir el comando. No hay migraciones de base de datos.

## Tamaño del job OAG en Redis

El avance viaja en `job.data`: `avance.pagina` (candidatos de la página en curso) y `avance.preparados` (tramos ya leídos). `MAX_FILAS` (10 000) acota la suma. Medido con `MEMORY USAGE`, repartiendo las filas mitad en página y mitad en preparados:

| Filas | Memoria | Por fila |
| --- | --- | --- |
| 100 | 68 KiB | 693 B |
| 1 000 | 768 KiB | 787 B |
| 5 000 | 3 687 KiB | 755 B |
| 10 000 (`MAX_FILAS`) | 7 373 KiB | 755 B |

Crecimiento lineal, ~755 B por fila (extrapolación fuera de 10 000: no medida). Esta medición reemplaza a la anterior (630 B por candidato, sin `preparados`).

**Riesgo detectado y mitigación aplicada (opción B).** El job conserva `data.avance` al terminar o fallar, y un job fallido lo usa para reanudar, así que no se limpia. Con la retención general (100 + 100) el peor caso teórico era 200 × ~7 MiB = ~1,4 GiB, contra un tope de 256 MiB. Ahora los jobs `mes` de OAG usan `RETENCION_OAG` (5 completos + 5 fallidos): peor caso **10 × 7,2 MiB = 72 MiB** (28 % del tope), y la prueba exige que quede por debajo del 50 %. Si un job fallido ya fue retirado, la reanudación vuelve a leer desde cero (`getJob` devuelve `undefined`); no se pierden datos publicados. Al llegar al tope, con `noeviction` fallan el encolado, la creación de sesiones, la revocación de tokens (503, fallo cerrado) y la cuota OAG: caída de servicio, no brecha de seguridad.

Trasladar el checkpoint a PostgreSQL (opción A, vinculada a T10) queda pendiente y solo se justifica si `MAX_FILAS` sube: con ~755 B por fila, el peor caso retenido superaría el 50 % del tope por encima de ~18 000 filas.

## Retención

La prueba encola 130 jobs completos y 130 fallidos por política y verifica, tras esperar a que terminen todos, que Redis conserva exactamente 100 (trabajo), 10 (periódico) y 5 (OAG) de cada tipo.

## Sesiones y caída de Redis

`AuthService.isTokenRevoked` y la revocación fallan cerrado (`ServiceUnavailableException`) si Redis no responde; ya lo cubre `auth.service.spec.ts`. No existe caché de lectura con expulsión, por lo que no se separó una segunda instancia; si se adopta una, debe ir en otra instancia, no en otra base lógica.

## Pendiente de medir

Verificación por lotes del ETL (streams de 1 000–5 000 filas): este ticket no añade pruebas; la cobertura vigente es la de los tickets ETL anteriores.


Conexiones por proceso y latencia p50/p95 de la caché: no hay caché de lecturas implementada, así que no hay consulta candidata que medir. El informe de conexiones queda para cuando se adopte.
