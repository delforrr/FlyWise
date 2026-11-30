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
- `backend/src/infrastructure/redis/redis.config.ts`: destino Redis único (`destinoRedis`) para BullMQ y el cliente directo, y políticas de retención con nombre (`RETENCION_TRABAJO` = 100, `RETENCION_PERIODICA` = 10, `RETENCION_OAG` = 5).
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

`AuthService.isTokenRevoked` y la revocación fallan cerrado (`ServiceUnavailableException`) si Redis no responde; ya lo cubre `auth.service.spec.ts`. La caché de lecturas (T18, abajo) no usa expulsión por memoria y no toca sesiones ni autenticación, por lo que no se separó una segunda instancia; si se adopta expulsión, debe ir en otra instancia, no en otra base lógica.

## Pendiente de medir

Verificación por lotes del ETL (streams de 1 000–5 000 filas): este ticket no añade pruebas; la cobertura vigente es la de los tickets ETL anteriores.

# Caché de lecturas públicas (T18)

Medido el 2026-11-29 con datos sintéticos: 3 500 aeropuertos, 1 000 aerolíneas, 60 000 rutas, 90 000 ofertas y 484 000 métricas (12 meses cerrados), en PostgreSQL y Redis de Docker Desktop sobre Windows; cliente, servidor Nest y contenedores comparten máquina, así que los p95 con 20 concurrentes son indicativos. El dataset es aleatorio con sesgo hacia hubs: una carga real puede cambiar los costos relativos. No se midió la tasa de aciertos real (la frecuencia de uso se dedujo del frontend, no de tráfico).

## Qué se cachea y qué no

| Lectura | Antes (p50, 1 / 20 concurrentes) | Después (p50, 1 / 20 concurrentes) | Decisión |
| --- | --- | --- | --- |
| `GET /metricas/mapa/opciones` | 115 / 394 ms | 3,1 / 18,9 ms | Cacheada, 1 clave (86 KB) |
| `GET /rutas/globales` modo global, límite 50 y 100 | 569–599 / 1 827–1 931 ms | 2,8–3,5 / 18–19 ms | Cacheada, solo sin filtros: límite × mes ≈ 56 claves |
| `GET /rutas/explorar` con origen = hub | 18 200 / 25 100 ms | 2 150–3 600 ms / sin medir (1) | No cacheada: se corrigió la consulta |
| `GET /aeropuertos/buscar` | 34 ms (`AA`) a 1 578 ms (3 500 coincidencias) | sin cambio en `AA`; ≈1 500 ms con 3 500 coincidencias | No cacheada: cardinalidad ilimitada contra Redis sin expulsión |
| `/paises`, `/aerolineas`, `/metricas/rutas`, `/aeropuertos/catalogo` | < 5 ms o sin consumidor | — | No cacheadas |

(1) Dos muestras secuenciales (2,2 y 3,6 s; la primera incluye el arranque en frío), sin medir con 20 concurrentes. `explorar` sin filtros pasó de 67 s (dos muestras) a 3,3 s (una). `buscar` con 3 500 coincidencias: 1 250–1 540 ms, una sola muestra tras el cambio. Los bytes de las respuestas no cambiaron (83 253 B de `explorar`; 86 528, 43 206 y 86 580 B de las cacheadas).

## Causa de la lentitud de `explorar` y `buscar`

El orden por cantidad de rutas incrustaba el agregado global (SQL escrito a mano) como subconsulta correlacionada y lo recalculaba por cada fila candidata. Ahora todo usa Prisma tipado: el conteo viaja en la misma consulta que filtra (`.with(cantidadesRutas(db))`) o se pide con `conCantidadesRutas`, y el orden se resuelve en la aplicación.

- `explorar`: se leen las ofertas candidatas con su aeropuerto de origen, se cuentan los orígenes distintos una vez y solo se carga el detalle de las elegidas.
- `buscar` y países: el conteo viene con el filtro y se ordena en la aplicación; solo las elegidas cargan su detalle.
- Cercanos: el conteo solo se muestra, así que se pide para las ≤50 filas ya elegidas.
- Costo de ordenar en la aplicación: se leen todas las candidatas del filtro (una búsqueda de un término muy amplio lee miles de filas). A igual cantidad de rutas, el desempate por nombre usa `localeCompare` en lugar de la colación de PostgreSQL, por lo que el orden entre empates puede diferir levemente.
- Queda SQL a mano solo en `seleccionarConexiones` (vista global; ya existía) y en las funciones de PostGIS de cercanos.

## Coherencia con la publicación

- Cache-aside en `LecturasCacheService` (`backend/src/infrastructure/cache`). La clave es `cache:v1:<recurso>:<huella de los parámetros normalizados>` y el valor guarda la generación con la que se leyó; solo se sirve si coincide con la vigente. La versión de contrato (`v1`) se sube si cambia la forma de un valor. Como la generación no forma parte de la clave, una ráfaga de invalidaciones (una importación avisa en cada lote) no acumula claves huérfanas.
- Hay una generación por dominio (`metricas`, `catalogo`) en `cache:gen:<dominio>`. El escritor la incrementa **después del commit** (`avisarCambio`): al terminar `recalcularPendientes` por lote, `PublicacionOagStore.publicar`, `BtsService.publicar`, toda escritura de catálogo (`escribirCatalogo`, que cubre la administración y las importaciones del ETL) y el vínculo país-catálogo de una importación sin intento, que escribe fuera de `escribirCatalogo`.
- Un lector que empezó antes de la promoción relee las generaciones antes de guardar y no guarda si cambiaron: no puede dejar una revisión anterior como vigente. Cubierto por la prueba de carrera de `test/cache-lecturas.e2e-spec.ts` con Redis real.
- El TTL (120 s) es solo el techo si falla un aviso, por ejemplo una caída del proceso entre el commit y el `INCR`; no sustituye al aviso. El tope de antigüedad ante ese caso es de 120 s. Si el `INCR` falla en un proceso vivo (con `noeviction` y la memoria llena, Redis rechaza justo esa escritura), la caché se omite durante el TTL máximo para que nada anterior al cambio se sirva; las lecturas van a PostgreSQL.
- El cambio de mes (la ventana de meses cerrados) forma parte de la clave, así que no depende de una escritura.

## Fallo de Redis

Toda operación de caché tiene un límite de 250 ms; tras un fallo la caché se omite 5 s para no pagar ese límite en cada lectura, y se consulta PostgreSQL. Los errores de la base se propagan y no se guardan. Un solo lector por clave rellena la caché dentro de cada proceso. Las sesiones y la revocación de tokens no usan este servicio y siguen fallando cerrado.

## Memoria

Redis sigue con `maxmemory 256mb` y `noeviction`, compartido con BullMQ y sesiones. Cada entrada tiene TTL y un tope de 256 KB (las mayores no se guardan). Hay una clave por variante, sin importar cuántas invalidaciones haya: ≈56 de `globales` (límite 10/20/50/100 × 13 períodos + sin período) y 1 de opciones, ≈2,5 MB, un 1 % del tope. Las generaciones son dos contadores. Con `noeviction`, `INCR` y `SET` fallan si Redis llega al tope, y la caché cae a la base. `buscar` y los modos `domestic`, `paises` y `continents` no se cachean justamente porque su cardinalidad (hasta ~62 000 pares por 13 meses) llenaría el tope.

## Reproducir

`npm --prefix backend run test:e2e -- cache-lecturas` (Redis y PostgreSQL reales). Cubre: la carrera de relleno contra promoción, una promoción con commit real en PostgreSQL con un lector que rellena durante ella (la prueba crea una aerolínea y la borra al terminar), el tope de TTL y tamaño, Redis que no responde, Redis apagado de verdad (puerto sin servicio) y la vista de opciones y de rutas globales. Los avisos de los escritores están en `src/infrastructure/cache/avisos-escritores.spec.ts`; el orden por conectividad, en `routes.service.spec.ts`, `airports.service.spec.ts` y `countries.service.spec.ts`.

Benchmark versionado: `node backend/scripts/bench-lecturas.mjs [urlBase] [repeticiones]` contra una API en marcha (solo lee). Medido el 2026-11-30 sobre la base de desarrollo real (≈49 000 aeropuertos, ≈37 000 rutas, 1 usuario), 40 peticiones, caché vacía al empezar:

| Lectura | Fallo (1.ª petición) | p50 / p95 en caliente (1) | p50 / p95 en caliente (20 concurrentes) |
| --- | --- | --- | --- |
| `GET /metricas/mapa/opciones` | 73 ms | 15,0 / 16,6 ms | 15,9 / 22,4 ms |
| `GET /rutas/globales` límite 50 | 955 ms | 15,0 / 16,7 ms | 30,4 / 40,2 ms |
| `GET /rutas/globales` límite 100 | 867 ms | 15,4 / 16,8 ms | 35,2 / 51,3 ms |

Los 15 ms de p50 son el piso de resolución del temporizador de Windows, no el costo del acierto. Cliente, API y contenedores comparten máquina. Esta tabla no sustituye la de arriba: el generador de datos sintéticos (60 000 rutas, 484 000 métricas) no se versionó, y esta base real no tiene métricas de puntualidad, así que `opciones` no refleja el costo medido con 484 000 métricas.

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

`AuthService.isTokenRevoked` y la revocación fallan cerrado (`ServiceUnavailableException`) si Redis no responde; ya lo cubre `auth.service.spec.ts`. La caché de lecturas (T18, abajo) no usa expulsión por memoria y no toca sesiones ni autenticación, por lo que no se separó una segunda instancia; si se adopta expulsión, debe ir en otra instancia, no en otra base lógica.

## Pendiente de medir

Verificación por lotes del ETL (streams de 1 000–5 000 filas): este ticket no añade pruebas; la cobertura vigente es la de los tickets ETL anteriores.

# Caché de lecturas públicas (T18)

Medido el 2026-11-29 con datos sintéticos: 3 500 aeropuertos, 1 000 aerolíneas, 60 000 rutas, 90 000 ofertas y 484 000 métricas (12 meses cerrados), en PostgreSQL y Redis de Docker Desktop sobre Windows; cliente, servidor Nest y contenedores comparten máquina, así que los p95 con 20 concurrentes son indicativos. El dataset es aleatorio con sesgo hacia hubs: una carga real puede cambiar los costos relativos. No se midió la tasa de aciertos real (la frecuencia de uso se dedujo del frontend, no de tráfico).

## Qué se cachea y qué no

| Lectura | Antes (p50, 1 / 20 concurrentes) | Después (p50, 1 / 20 concurrentes) | Decisión |
| --- | --- | --- | --- |
| `GET /metricas/mapa/opciones` | 115 / 394 ms | 3,1 / 18,9 ms | Cacheada, 1 clave (86 KB) |
| `GET /rutas/globales` modo global, límite 50 y 100 | 569–599 / 1 827–1 931 ms | 2,8–3,5 / 18–19 ms | Cacheada, solo sin filtros: límite × mes ≈ 56 claves |
| `GET /rutas/explorar` con origen = hub | 18 200 / 25 100 ms | 2 150–3 600 ms / sin medir (1) | No cacheada: se corrigió la consulta |
| `GET /aeropuertos/buscar` | 34 ms (`AA`) a 1 578 ms (3 500 coincidencias) | sin cambio en `AA`; ≈1 500 ms con 3 500 coincidencias | No cacheada: cardinalidad ilimitada contra Redis sin expulsión |
| `/paises`, `/aerolineas`, `/metricas/rutas`, `/aeropuertos/catalogo` | < 5 ms o sin consumidor | — | No cacheadas |

(1) Dos muestras secuenciales (2,2 y 3,6 s; la primera incluye el arranque en frío), sin medir con 20 concurrentes. `explorar` sin filtros pasó de 67 s (dos muestras) a 3,3 s (una). `buscar` con 3 500 coincidencias: 1 250–1 540 ms, una sola muestra tras el cambio. Los bytes de las respuestas no cambiaron (83 253 B de `explorar`; 86 528, 43 206 y 86 580 B de las cacheadas).

## Causa de la lentitud de `explorar` y `buscar`

El orden por cantidad de rutas incrustaba el agregado global (SQL escrito a mano) como subconsulta correlacionada y lo recalculaba por cada fila candidata. Ahora todo usa Prisma tipado: el conteo viaja en la misma consulta que filtra (`.with(cantidadesRutas(db))`) o se pide con `conCantidadesRutas`, y el orden se resuelve en la aplicación.

- `explorar`: se leen las ofertas candidatas con su aeropuerto de origen, se cuentan los orígenes distintos una vez y solo se carga el detalle de las elegidas.
- `buscar` y países: el conteo viene con el filtro y se ordena en la aplicación; solo las elegidas cargan su detalle.
- Cercanos: el conteo solo se muestra, así que se pide para las ≤50 filas ya elegidas.
- Costo de ordenar en la aplicación: se leen todas las candidatas del filtro (una búsqueda de un término muy amplio lee miles de filas). A igual cantidad de rutas, el desempate por nombre usa `localeCompare` en lugar de la colación de PostgreSQL, por lo que el orden entre empates puede diferir levemente.
- Queda SQL a mano solo en `seleccionarConexiones` (vista global; ya existía) y en las funciones de PostGIS de cercanos.

## Coherencia con la publicación

- Cache-aside en `LecturasCacheService` (`backend/src/infrastructure/cache`). La clave es `cache:v1:<recurso>:<huella de los parámetros normalizados>` y el valor guarda la generación con la que se leyó; solo se sirve si coincide con la vigente. La versión de contrato (`v1`) se sube si cambia la forma de un valor. Como la generación no forma parte de la clave, una ráfaga de invalidaciones (una importación avisa en cada lote) no acumula claves huérfanas.
- Hay una generación por dominio (`metricas`, `catalogo`) en `cache:gen:<dominio>`. El escritor la incrementa **después del commit** (`avisarCambio`): al terminar `recalcularPendientes` por lote, `PublicacionOagStore.publicar`, `BtsService.publicar`, toda escritura de catálogo (`escribirCatalogo`, que cubre la administración y las importaciones del ETL) y el vínculo país-catálogo de una importación sin intento, que escribe fuera de `escribirCatalogo`.
- Un lector que empezó antes de la promoción relee las generaciones antes de guardar y no guarda si cambiaron: no puede dejar una revisión anterior como vigente. Cubierto por la prueba de carrera de `test/cache-lecturas.e2e-spec.ts` con Redis real.
- El TTL (120 s) es solo el techo si falla un aviso, por ejemplo una caída del proceso entre el commit y el `INCR`; no sustituye al aviso. El tope de antigüedad ante ese caso es de 120 s. Si el `INCR` falla en un proceso vivo (con `noeviction` y la memoria llena, Redis rechaza justo esa escritura), la caché se omite durante el TTL máximo para que nada anterior al cambio se sirva; las lecturas van a PostgreSQL.
- El cambio de mes (la ventana de meses cerrados) forma parte de la clave, así que no depende de una escritura.

## Fallo de Redis

Toda operación de caché tiene un límite de 250 ms; tras un fallo la caché se omite 5 s para no pagar ese límite en cada lectura, y se consulta PostgreSQL. Los errores de la base se propagan y no se guardan. Un solo lector por clave rellena la caché dentro de cada proceso. Las sesiones y la revocación de tokens no usan este servicio y siguen fallando cerrado.

## Memoria

Redis sigue con `maxmemory 256mb` y `noeviction`, compartido con BullMQ y sesiones. Cada entrada tiene TTL y un tope de 256 KB (las mayores no se guardan). Hay una clave por variante, sin importar cuántas invalidaciones haya: ≈56 de `globales` (límite 10/20/50/100 × 13 períodos + sin período) y 1 de opciones, ≈2,5 MB, un 1 % del tope. Las generaciones son dos contadores. Con `noeviction`, `INCR` y `SET` fallan si Redis llega al tope, y la caché cae a la base. `buscar` y los modos `domestic`, `paises` y `continents` no se cachean justamente porque su cardinalidad (hasta ~62 000 pares por 13 meses) llenaría el tope.

## Reproducir

`npm --prefix backend run test:e2e -- cache-lecturas` (Redis y PostgreSQL reales; la prueba de carrera usa Redis; la de opciones del mapa corre en una transacción con rollback). Los avisos de los escritores están en `src/infrastructure/cache/avisos-escritores.spec.ts`; el orden por conectividad, en `routes.service.spec.ts`, `airports.service.spec.ts` y `countries.service.spec.ts`, y de punta a punta en los E2E de mapa y rutas. El benchmark usó el dataset sintético descrito arriba sobre una base descartable, con la API mínima de lecturas y sin BullMQ; no está versionado en el repositorio.

## Aplicar y revertir

Sin migraciones ni cambios de configuración de Redis. Desplegar el código activa la caché; para revertir basta con volver al commit anterior (las claves `cache:*` expiran solas en 2 minutos y no se lee nada de ellas). Desactivar sin revertir: no hay interruptor; el servicio es opcional por inyección, no por variable de entorno.
