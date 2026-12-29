# 0003. Carga mensual de OAG por muestreo de rutas

**Estado:** aceptada (2026-12-08). Pendiente de validar con la primera carga real.

## Contexto

OAG (Flight Info API) es la fuente de puntualidad para las rutas que no cubre BTS (vuelos fuera de EE. UU.). El plan gratuito de la suscripción tiene dos límites:

- **Presupuesto:** 1.000 llamadas por período de facturación. El período no coincide con el mes calendario: se renueva un día fijo (`OAG_QUOTA_RENEWAL_DAY`).
- **Ritmo:** una llamada cada ~6 s (`OAG_MIN_REQUEST_INTERVAL_MS=6100`), con respuestas 429 y `Retry-After` si se excede.

Cada página devuelve como mucho 10 vuelos. Leer un mes completo de una ruta consume una página por cada día con vuelos y más si hay varias frecuencias diarias: con el presupuesto completo alcanzaba para unas 23 rutas. Eso no sirve para colorear el mapa.

## Decisión

La carga mensual muestrea en lugar de leer el mes entero:

1. **Qué rutas (plan mensual):** primero las rutas fijas configuradas en el servicio; después las más populares del catálogo, repartidas en proporción por región, en ambos sentidos. Se excluyen los pares que ya publican completos BTS (domésticos de EE. UU.) y ANAC Brasil (desde, hacia o dentro de Brasil). Objetivo: **300 rutas dirigidas** con datos (`OBJETIVO_RUTAS_OAG`).
2. **Cuánto de cada ruta:** **3 páginas** (`PAGINAS_MUESTRA_OAG`), una por fecha. Las fechas están separadas 10 días y el día de arranque rota con la posición de la ruta en el plan (`1 + índice mod 7`). Así cada ruta cae en tres días de la semana distintos y, entre todas, se cubren los siete.
   - **Franjas horarias:** OAG ordena por hora de salida, así que una página de un día con más de 10 vuelos solo trae los primeros. Si la primera fecha no entra en una página, la segunda se lee desde las 12:00 y la tercera desde las 17:00 (hora local del origen, con un rango en `DepartureDateTime`). Si el día entra entero, las tres fechas se leen completas: partirlas daría menos vuelos por las mismas llamadas.
3. **Cómo se reparte en el tiempo:**
   - Lotes de 10 rutas (`TRAMOS_POR_LOTE_OAG`). Cada lote es una ejecución que se publica sola: ante un corte se pierde como mucho un lote.
   - Tandas de 30 minutos, disparadas por el cron `0 1-6 7 * *` (día 7, de 1 a 6 h de Buenos Aires). Las últimas tandas son de repuesto.
   - Las rutas que OAG informa sin datos no se vuelven a pedir en el mes.
4. **Reserva:** la carga mensual deja **100 llamadas** sin usar (`RESERVA_LLAMADAS_OAG`) para pedidos manuales del administrador. Un tramo pedido a mano se lee completo, no muestreado.
   - **Últimos 3 días antes de la renovación:** la reserva y el objetivo de 300 dejan de regir, y la carga mensual usa todas las llamadas que queden. OAG no las acumula: las que no se gastan se pierden. No se dispara sola; hace falta «Importar» o un horario programado en esos días.
5. **Presupuesto y ritmo son mecanismos separados:**
   - El ritmo (`CuotaOag`, en Redis) demora una llamada hasta que se pueda hacer.
   - El presupuesto (`PresupuestoOag`) la impide si no quedan llamadas en el período; un 429 que anuncia la cuota agotada lo cierra hasta la renovación.

## Consecuencias

- **A favor:** con el mismo plan gratuito se cubren cientos de rutas en lugar de ~23. Un corte deja publicado lo ya leído.
- **En contra:**
  - **Precisión:** la OTP-15 de una ruta OAG sale de unas 30 operaciones (3 páginas de 10), no del mes completo. Es una estimación. El mapa la colorea igual que una ruta BTS completa y hoy no muestra un aviso de muestra.
  - **Reparto horario aproximado:** las franjas cubren todo el día, pero no pesan cada hora igual. En una ruta con pocos más de 10 vuelos diarios, parte de la tarde puede entrar en dos fechas; en una con más de 30 quedan horas sin leer dentro de cada franja.
  - **Cobertura variable:** si la cuota se agota antes de terminar, el mes queda con menos de 300 rutas con datos.
- **Pendiente:** la primera carga real con muestreo, a partir de la renovación de la cuota (~13/12/2026), para confirmar el consumo por ruta.

## Verificación del orden (22/12/2026)

Cinco llamadas de prueba, todas con estado real de los vuelos:

| Consulta | Vuelos del día | Hasta dónde llega la primera página |
| --- | --- | --- |
| LHR–DUB 11/11/2026 | 15 | 15:25 |
| LHR–DUB 13/05/2026 | 18 | 15:10 |
| LHR–DUB 10/12/2025 | 15 | 15:30 |
| HKG–BKK 11/11/2026 | 17 | 14:30 |
| LHR–DUB 11/11/2026, de 14:00 a 23:59 | 7 | completa |

- Los vuelos llegan ordenados por salida: leer siempre la primera página dejaba afuera la tarde y la noche, donde se acumulan las demoras, y la OTP-15 habría salido inflada.
- Las fechas son locales del origen: la consulta de HKG incluye un vuelo de las 07:55 locales, que en UTC es del día anterior. El rango horario se probó solo en Londres en invierno, donde la hora local y la UTC coinciden; se toma como local porque el cursor de OAG también lo es.
- Hay historial de al menos un año.

## Dónde está en el código

- `backend/src/proveedores/oag/aplicacion/muestra-oag.ts`: fechas y franjas de la muestra.
- `backend/src/proveedores/oag/aplicacion/campania-oag.ts`: plan mensual, lotes, tandas y reserva.
- `backend/src/proveedores/oag/aplicacion/presupuesto-oag.ts` y `backend/src/proveedores/oag/cuota-oag.ts`: presupuesto y ritmo.
- `backend/src/catalogo/dominio/popularidad-rutas.ts`: ranking por regiones y exclusión de lo que cubren BTS y ANAC Brasil.
