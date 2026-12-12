# 0004. Publicación de OTP-15 por población, con autoridad de fuente

**Estado:** aceptada.

## Contexto

Varias fuentes aportan vuelos con puntualidad: BTS (EE. UU.), OAG (resto del mundo, por muestreo), ANAC Brasil (VRA) y cargas compatibles. Una misma ruta y aerolínea en un mismo mes puede aparecer en más de una. El mapa necesita un único valor de OTP-15 por población, con estas condiciones:

- **Estable:** una carga parcial, fallida o en curso no puede dejar el mapa con datos a medias.
- **Atribuible:** cada métrica tiene que decir de qué ejecución y fuente sale.
- **Protegida:** una fuente de menor calidad no debe pisar en silencio la métrica de otra. Por ejemplo, una muestra de OAG no debe reemplazar el mes completo de BTS.

## Decisión

1. **Unidad de publicación:** la población `(origen, destino, aerolínea, período)`, que es la clave de `metricas_ruta`. Cada fila guarda contadores, no porcentajes: OTP-15 = puntuales / elegibles. Así los meses se agregan sumando contadores y nunca se promedian porcentajes.
2. **Cálculo en el dominio** (`operaciones/otp/dominio/otp.ts`), en TypeScript y no en SQL:
   - Un vuelo es puntual si llega con 15 minutos de demora o menos.
   - Un cancelado no es elegible.
   - Un desviado es elegible y no puntual.
   - Un vuelo sin estado o sin demora informada no tiene evidencia y no cuenta.
3. **Inmutabilidad por ejecución:**
   - Los vuelos se guardan colgados de su ejecución y nunca se editan.
   - Publicar es recalcular la población desde los vuelos de una ejecución y apuntar `metricas_ruta.ejecucion_id` a ella.
   - Solo publica una ejecución que terminó con descarga completa y cobertura validada (estado `ready`).
4. **Autoridad de fuente** (`autoridad-publicacion.ts`, función `admiteFuente`): una población se publica si se cumple alguna de estas condiciones:
   - no tiene métrica;
   - su métrica actual es de la misma fuente;
   - el administrador autorizó explícitamente el cambio de fuente para esa población (`autorizarCambioFuente` al disparar la carga).
   Si no, la métrica vigente se conserva y la candidata se descarta. El panel lista antes los tramos afectados (`GET /api/etl/procesos/:id/cambios-de-fuente`).
5. **Atomicidad:** cada publicación corre en una transacción con un bloqueo transaccional (`bloquear(tx, 'metricas')`) que serializa las escrituras sobre `metricas_ruta`. Después del commit se renueva la generación de la caché de lecturas y se encola su calentamiento.

## Consecuencias

- **A favor:**
  - El mapa siempre muestra el último resultado válido de cada población.
  - Cada número se rastrea hasta su ejecución, su fuente y sus filas descartadas.
  - Un cambio de fuente es una decisión visible del administrador, no un efecto lateral del orden de las cargas.
- **En contra:**
  - Republicar una población exige volver a leer sus vuelos.
  - Una fuente nueva no puede «mejorar» una población existente sin la autorización manual.
- **Barrido de pendientes, retirado (2026-12):**
  - Una versión anterior marcaba como pendiente (`metricas_ruta.pendiente`) la población de cada operación cargada, y un trabajo de la cola `metrics-queue`, programado cada 5 s, la recalculaba. Si el recálculo fallaba, el mensaje quedaba en `error_actualizacion`. Era un *outbox* persistente que toleraba perder la notificación de la cola.
  - Desde que la publicación recalcula la población dentro de la transacción que la publica (punto 3), ningún flujo marcaba filas: el barrido corría sin encontrar trabajo. La base de desarrollo no tenía filas pendientes ni con error.
  - Se eliminaron el barrido, la cola y las dos columnas (migración `20261212T1846_sin_barrido_pendientes`), en un solo paso. Al desplegar, la API anterior puede fallar unos segundos entre la migración y el reinicio, y volver a una imagen anterior exige restaurar el respaldo previo a migrar. Se aceptó por ser una sola VM sin cargas durante el despliegue.
  - El worker borra de Redis la cola retirada al arrancar (`COLAS_RETIRADAS` en `infraestructura/colas/colas-retiradas.ts`). Si no, el programador persistido seguiría creando trabajos sin worker.
  - Si alguna vez hace falta recalcular por otra causa (por ejemplo, una edición manual del catálogo), se publica de nuevo la población desde su ejecución vigente, como en el punto 3.

## Dónde está en el código

- `backend/src/operaciones/otp/dominio/otp.ts` y `autoridad-publicacion.ts`: reglas.
- `backend/src/operaciones/otp/infraestructura/poblaciones-candidatas.repository.ts` y `publicacion.repository.ts`: publicación transaccional.
- [Diagrama de carga y publicación](../diagrams/04-carga-publicacion.mermaid).
