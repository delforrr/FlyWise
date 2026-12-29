# FlyWise: Sistema de Inteligencia de Vuelos Comerciales y Exploración de Rutas

## 1. Descripción General

FlyWise es una plataforma orientada al análisis de confiabilidad operativa en la aviación comercial y a la visualización interactiva de redes globales de transporte aéreo.

El sistema proporciona a los usuarios finales información sobre la puntualidad histórica de vuelos mediante el estándar internacional OTP-15, desglosada por tramo y aerolínea, a través de un mapa interactivo. Asimismo, incluye un módulo de administración para la orquestación, ingestión y supervisión de pipelines ETL asíncronos sobre conjuntos de datos abiertos del sector aeronáutico.

### Objetivos del Sistema

- Proveer análisis cuantitativo de la puntualidad histórica, cancelaciones y demoras promedio por par de conexión y operador aéreo.
- Renderizar redes geoespaciales a escala global con codificación visual por desempeño operativo mediante capas aceleradas por GPU a 60 FPS.
- Ejecutar procesos de extracción, transformación y carga (ETL) de conjuntos de datos masivos de forma asíncrona.

### Documentación

| Documento | Contenido |
| --- | --- |
| [docs/api.md](docs/api.md) | Convenciones de la API, errores, sesión y roles, monitoreo en vivo y cargas. La referencia interactiva está en `/api/docs`. |
| [docs/decisiones/](docs/decisiones/README.md) | Decisiones de arquitectura: proceso único, Prisma 8 RC, muestreo de OAG y publicación de OTP-15. |
| [docs/diagrams/](docs/diagrams) | Diagramas Mermaid: capas, clases, dominio (ER), carga y publicación, casos de uso, componentes y despliegue. |
| [AGENTS.md](AGENTS.md) | Flujo de trabajo, estándares de código, invariantes de arquitectura y Quality Gate. |

## 2. Dominio y Métricas Aeronáuticas

### Estándar OTP-15 (On-Time Performance)

El estándar de la industria aeronáutica califica un vuelo como puntual (On-Time) si su arribo efectivo se registra con un retraso menor o igual a 15 minutos respecto a la hora programada en el itinerario oficial.

La métrica se expresa mediante la siguiente relación:

```text
OTP-15 (%) = (Arribos con demora <= 15 minutos / Total de vuelos operados) * 100
```

### Indicadores por tramo y consultas del mapa

Junto al OTP-15, cada ruta y aerolínea publica dos indicadores del mes:

- **Tasa de cancelación (%)** = cancelados / (vuelos totales − vuelos sin estado conocido). Los vuelos sin estado no cuentan como operados.
- **Demora promedio de llegada (min)** = demora total / (vuelos elegibles de OTP-15 − desviados). Un valor negativo es adelanto. Ambos son `null` sin base.

Parámetros de `GET /api/rutas/explorar` y `GET /api/rutas/globales`:

- `periodo` (`AAAA-MM`, últimos 12 meses cerrados) o `fecha` (`AAAA-MM-DD`, puede ser futura): excluyentes. La fecha se lleva al mismo mes del año más reciente con datos publicados; la respuesta informa el `periodo` usado (`null` si ese mes no tiene datos).
- `riesgoMaximo` (0–100): riesgo de retraso = 100 − OTP-15 combinado de las aerolíneas del par. Excluye las rutas sin métrica; ausente, no filtra. Con `fecha` o `riesgoMaximo` la vista global no se cachea.

`GET /api/metricas/resumen` (público, cacheado) devuelve `periodo`, `otp15` (ponderado por vuelos), `rutasConMetrica` y `aerolineasConMetrica` del último período publicado.

`GET /api/metricas/tendencia?origenId&destinoId` devuelve los doce meses cerrados (`periodos`) y una serie por aerolínea más la del par (`aerolinea: null`, que suma contadores en lugar de promediar porcentajes). Cada punto trae `vuelos`, `otp15`, `tasaCancelacion` y `demoraPromedioMin`, con `null` en los meses sin métrica publicada. La tarjeta del tramo lo muestra como sparkline.

`GET /api/metricas/escalas?origenId&destinoId[&periodo][&limite=5]` lista alternativas A→X→B con vuelo directo vigente en cada tramo (ofertas con `escalas = 0`), descarta desvíos de más de 1,6 veces la distancia directa y ordena por `otp15Combinado`. El combinado es el **producto** de los OTP-15 de cada tramo: una aproximación que supone tramos independientes y no modela el tiempo de conexión. El panel las ofrece cuando el par no tiene vuelo directo o su OTP es de nivel bajo.

El módulo turístico (RF-04, `/api/destinos`) se describe en la sección 4.5.

### Indicadores por aeropuerto

`GET /api/metricas/aeropuertos/:id/indicadores` (público, cacheado) devuelve `puntualidad` (llegadas de EUROCONTROL: semana, acumulado anual y tendencia) y `actividad` (despegues, aterrizajes y destinos del último mes ANAC); cada bloque es `null` si la fuente no publicó nada. Se muestra en la ficha de destino y en el tooltip del aeropuerto. `GET /api/metricas/mapa/contexto?origenId&destinoId[&periodo]` agrega a la tarjeta del tramo despegues por día y operadores; sin mes usa lo último publicado. La puntualidad de llegada de EUROCONTROL no es OTP-15: no se mezcla con él ni colorea arcos.

**Administración de fuentes.** Cada fuente tiene su página en `/admin/fuentes/<slug>`, con un nombre legible y estable (por ejemplo `oag` u `ourairports-aeropuertos`). Los paneles de ANAC, EUROCONTROL, BTS, ANAC Brasil y OAG comparten las pestañas Datos, Historial, Pendientes de vincular y Configuración; las fuentes de catálogo y las propias muestran el resultado de la última carga, la próxima y sus errores, la carga en curso y el historial. Un mes de BTS se carga desde Cargas, un mes de ANAC Brasil desde su página (`/admin/fuentes/anac-brasil`) y un tramo suelto de OAG desde su página; Vuelos solo consulta. Cada carga fallida informa su causa (por ejemplo, período no publicado). ANAC vincula solo los aeródromos con código OACI conocido (listado oficial de 2022) y EUROCONTROL conserva las últimas 12 instantáneas por producto.

### Codificación Semántica de Rutas

La representación visual de los arcos de vuelo refleja el desempeño histórico del tramo:

- Verde (Puntualidad Alta): OTP-15 superior al 85%.
- Amarillo (Puntualidad Moderada): OTP-15 entre el 60% y el 85%.
- Rojo (Puntualidad Deficiente / Alta Demora): OTP-15 inferior al 60%.

### Modelo Analítico y Clave de Agregación

El [contrato de Prisma](backend/prisma/contract.prisma) describe entidades y restricciones; el [diagrama de dominio](docs/diagrams/03-dominio.mermaid) muestra su estructura. La documentación interactiva de la API está disponible en `/api/docs`.

Las cuentas ADMIN pueden administrar aeropuertos, aerolíneas y rutas desde `/admin/aeropuertos`, `/admin/aerolineas` y `/admin/rutas`. Las operaciones y sus métricas son de solo lectura: los metadatos de edición manual se retiraron.

Las consultas analíticas de rendimiento operan sobre la tupla:

```text
(Aeropuerto Origen, Aeropuerto Destino, Aerolínea Operadora, Periodo Temporal)
```

### Fuentes de Datos Abiertas

- **OurAirports:** Catálogo geoespacial de aeropuertos, códigos IATA e ICAO, coordenadas geográficas bajo estándar WGS 84 (SRID 4326), elevación y país.
- **OpenFlights:** Mapeo de rutas globales, pares de conexión y aerolíneas activas.
- **BTS TranStats** (Bureau of Transportation Statistics): Métricas mensuales de operaciones por ruta y aerolínea (vuelos, demoras y cancelaciones) con las que se publica la puntualidad OTP-15.
- **ANAC Brasil, VRA** (Voo Regular Ativo, datos abiertos de `sistemas.anac.gov.br`): un CSV mensual con cada vuelo regular desde, hacia y dentro de Brasil, con horarios previstos y reales (hora de Brasília, UTC−3) y cancelaciones. Se carga desde 2020-01, se leen solo las líneas regulares de pasajeros (N e I), se descartan los tramos que no tocan Brasil, aeródromos y empresas se resuelven por código ICAO contra el catálogo, y alimenta la puntualidad OTP-15 sin pisar la métrica de otra fuente. ANAC publica cada mes hacia fines del siguiente; el servicio de sistema corre el día 5 y toma el último mes publicado.
- **OAG** (API de pago, opcional): Métricas mensuales de operaciones por ruta y aerolínea; requiere `OAG_SUBSCRIPTION_KEY` y respeta la cuota del plan contratado. Sin clave, el resto del sistema funciona con las demás fuentes.
- **ANAC:** Movimientos de aeropuertos (despegues y aterrizajes con fecha UTC, operador, clase y clasificación del vuelo), como actividad por aeropuerto; no alimenta la puntualidad por ruta.
- **EUROCONTROL:** Indicadores de puntualidad y operación por aeropuerto y por red europea (libros Excel publicados), consultados como indicadores externos; no alimentan el OTP-15 por ruta.
- **Wikivoyage, Wikimedia Commons, Wikidata y GDACS:** Consultados en vivo, con caché, por el módulo turístico (sección 4.5); no se guardan en la base.

## 3. Arquitectura del Sistema

```mermaid
flowchart TD
    subgraph Frontend["Frontend (Nuxt 4 / Vue 3)"]
        UI["Interfaz y HUD (Nuxt UI v4 + Tailwind CSS v4)"]
        Map["Motor Cartográfico (MapLibre GL JS + Deck.gl WebGL)"]
    end

    subgraph Backend["Backend (NestJS 11)"]
        REST["Controladores REST y DTOs (ValidationPipe)"]
        Auth["Control de Acceso y Seguridad (Passport JWT)"]
        Services["Servicios de Dominio (Airports, Routes, Metrics)"]
        ETL["Procesadores de Ingesta (BullMQ + Streams)"]
    end

    subgraph Storage["Persistencia e Infraestructura"]
        Postgres[("PostgreSQL 16 + PostGIS (Datos Relacionales y Espaciales SRID 4326)")]
        Redis[("Redis 7 + BullMQ (Colas de Ingesta y Memoria Caché)")]
    end

    UI -->|"HTTP / REST (JSON)"| REST
    Map -->|"HTTP / REST (JSON)"| REST
    REST --> Auth
    REST --> Services
    Services -->|"Consultas Espaciales y Relacionales"| Postgres
    ETL -->|"Gestión de Trabajos y Lotes"| Redis
    ETL -->|"Carga Masiva de Datos"| Postgres
    Services -.->|"Lectura de Caché"| Redis
```

### Arquitectura de la ingesta

`proveedores → ingesta → operaciones, catalogo → common, infraestructura`; las interfaces viven junto a su consumidor y `eslint.config.mjs` junto con `src/limites-imports.spec.ts` verifican los límites.

- **Strategy por proveedor (`RegistroEjecutores`):** cada proveedor registra al crearse su ejecutor (`EjecutorOperaciones` para OAG y BTS, `EjecutorCatalogo` para los catálogos) y sus servicios de sistema. `ingesta` despacha por nombre de proveedor sin importarlos: **solo puede importar `proveedores/comun`** (regla explícita en ESLint). Agregar una fuente no modifica el despachador.
- **Ciclo común (`CicloEjecucion`):** todas las fuentes (EUROCONTROL, ANAC, catálogos, OAG, BTS) comparten el ciclo reservar intento → procesar → publicar → registrar fallo (`ingesta/aplicacion/ciclo-ejecucion.ts`, puro). Cada fuente aporta solo sus pasos y cómo traduce un error en desenlace; las ejecuciones, su recuperación y el encolado viven en `ingesta/ejecuciones/`.
- **Fachadas:** `ProcesosService`, `BtsService`, `RutasService` y `OtpService` solo delegan en piezas con una responsabilidad (programación, historial, recuperación, consultas, repositorios). Los controladores y las URLs, colas y trabajos no cambian. `OagService` no es una fachada: contiene los pedidos de carga de OAG (qué tramos, si se pueden pedir, registro y encolado), y el procesador usa directamente `ProcesarOag` y `RecuperacionOag`.
- **I/O en repositories:** controllers y services no importan `PrismaService`: coordinan y aplican reglas, y la persistencia vive en clases `*.repository.ts`, que además abren las transacciones de su agregado (cada método lo documenta). Las excepciones están en la lista `PRISMA_PERMITIDO` de `eslint.config.mjs`, que `src/limites-imports.spec.ts` verifica recorriendo el árbol.
- **Complejidad acotada:** `eslint.config.mjs` exige `complexity` ≤ 10, `max-depth` ≤ 3, `max-params` ≤ 4, `max-lines-per-function` ≤ 60 y `max-lines` ≤ 400 en `src/**/*.ts` (sin specs); la deuda pendiente se lista en `DEUDA_COMPLEJIDAD`.

### Componentes Tecnológicos

- **Frontend:**
  - Framework: Nuxt 4 (Vue 3, Vite, TypeScript).
  - Mapa interactivo: MapLibre GL JS, Deck.gl v9.
  - Interfaz de Usuario: Nuxt UI v4 y Tailwind CSS v4.
- **Backend:**
  - Framework: NestJS 11.
  - Capa de Datos: Prisma ORM sobre PostgreSQL 16 con extensión PostGIS.
  - Procesamiento Asíncrono: Redis 7 y BullMQ.

## 4. Módulos y Funcionalidades del Sistema

### 4.1 Explorador Cartográfico y HUD de Vuelo (Frontend)

- **Visualizador de Red Global:** Renderizado interactivo de rutas comerciales mediante arcos geodésicos coloreados según el indicador OTP-15.
- **HUD de Control:** Instrumental de navegación que incluye brújula dinámica, indicador de inclinación.
- **Panel de Comando Global:** Acceso mediante la combinación de teclas `Cmd+K` o `Ctrl+K` para búsqueda rápida de aeropuertos, rutas directas y ejecución de atajos del sistema.
- **Atajos de Teclado:** Controles rápidos para centrado cardinal norte, alternancia de vista tridimensional, apertura de búsqueda y despliegue del manual de atajos.
- **Tooltips Dinámicos:** Inspección en tiempo real de arcos y nodos aeroportuarios con la distancia en kilómetros y las coordenadas de cada aeropuerto.

### 4.2 Auditoría y Comparativa de Rutas

- **Desglose por Operador:** Detalle comparativo de aerolíneas que operan el tramo seleccionado, ordenadas por puntualidad histórica, demoras promedio y tasa de cancelación.
- **Tendencias Temporales:** Gráficos vectoriales SVG compactos que muestran la evolución mensual del índice OTP-15 en los periodos históricos registrados.
- **Conexiones y Alternativas con Escala:** Identificación de itinerarios alternativos con escalas intermedias ante la ausencia de servicios directos o indicadores deficientes en el tramo principal.

### 4.3 Centro de Ingesta y Monitoreo ETL (Panel de Administración)

```mermaid
flowchart LR
    subgraph Fuentes["Fuentes de Datos Abiertas"]
        OA["OurAirports (Aeropuertos)"]
        OF["OpenFlights (Rutas)"]
        BTS["BTS (Métricas mensuales)"]
        OAG["OAG (API de pago, opcional)"]
        ANAC["ANAC (Movimientos por aeropuerto)"]
        EURO["EUROCONTROL (Indicadores por aeropuerto y red)"]
    end

    subgraph Procesamiento["Pipeline de Ingesta (Backend)"]
        Stream["Flujos Continuos (Node.js Streams / csv-parser)"]
        Batch["Segmentación en Lotes (1.000 a 5.000 filas)"]
        Workers["Workers Desacoplados (BullMQ)"]
    end

    subgraph Destino["Almacenamiento y Caché"]
        DB[("PostgreSQL 16 + PostGIS")]
        Cache[("Redis 7 (Cache-Warming)")]
    end

    OA --> Stream
    OF --> Stream
    BTS --> Stream
    OAG --> Stream
    ANAC --> Stream
    EURO --> Stream
    Stream --> Batch
    Batch --> Workers
    Workers -->|"Inserción Transaccional"| DB
    Workers -->|"Precálculo de Rutas Frecuentes"| Cache
```

- **Supervisión de Pipelines:** Monitoreo del estado de sincronización de cada fuente de datos configurada (OurAirports, OpenFlights, BTS TranStats, OAG, ANAC, EUROCONTROL).
- **Registro de Auditoría en Tiempo Real:** Consola de eventos con métricas de lotes procesados, tiempos de ejecución y registro de excepciones.
- **Gestión de Descarte de Registros:** Inspección de muestras de datos inconsistentes descartadas durante la ingestión y herramientas de reintento selectivo.
- **Controles de Flujo:** Disparo manual de sincronizaciones, pausa de colas y reintento de tareas fallidas.

### 4.4 Acceso administrativo y sesiones recordadas

Todas las rutas `/admin/**` requieren una sesión, incluida la navegación directa y SSR. “Recordar sesión” mantiene el acceso durante un máximo de 7 días, sin marcarlo, la sesión tiene un máximo de 24 horas. El botón “Salir” revoca la sesión en el backend.


### 4.5 Módulo turístico (destinos por ciudad)

Páginas públicas `/destinos` (índice) y `/destinos/[iata]` (ficha). Se llega desde el botón «Explorar destino» de la tarjeta del par en el mapa y el ítem «Destinos» del menú. Una ciudad agrupa sus aeropuertos del catálogo: mismo país y mismo nombre de ciudad sin tildes, mayúsculas ni aclaraciones entre paréntesis (EZE y AEP son Buenos Aires). Cualquier IATA de la ciudad abre la misma ficha.

- `GET /api/destinos?q=` busca ciudades por nombre (sin tildes) o IATA, con el IATA exacto primero. `GET /api/destinos/destacados` lista las 12 ciudades con más rutas. Cada ciudad trae `nombreEs` (Wikidata) y `foto` (miniatura de Commons con su atribución); si las fuentes no responden en 1,5 s (búsqueda) o 4 s (destacadas) salen en `null` y la consulta sigue en segundo plano para llenar la caché.
- `GET /api/destinos/:iata[?origen=IATA]` arma la ficha:
  - Introducción, portada con atribución (la foto de la ciudad en Wikidata; el banner de Wikivoyage si no hay foto), galería de hasta 8 fotos del artículo con su epígrafe y las secciones Ver, Hacer, Comer, Salir, Comprar y Seguridad, con coordenadas para el mapa de atracciones. Los 8 primeros listados de cada sección llevan `imagen`: la de su `image=` o, si no tiene, la foto (P18) de su entidad de Wikidata; si esas fuentes fallan, siguen sin foto.
  - Datos prácticos: moneda, idiomas, huso horario, enchufes y prefijo telefónico.
  - Eventos naturales cercanos.
  - Clima: el actual, el pronóstico de 5 días y los promedios mensuales de los últimos 5 años completos, con la «mejor época» (meses con máxima media entre 18 y 28 °C que no sean lluviosos: 50 mm o más y más de 1,5 veces la mediana anual; si ninguno cumple, los tres no lluviosos más templados).
  - «Llegar en avión»: las llegadas directas con el OTP-15 del último mes publicado. `origen` destaca el par que se venía mirando en el mapa.
- `GET /api/destinos/:iata/itinerario[?dias=1..5]` (RF-04.2, 3 días por defecto) sugiere qué visitar cada día:
  - Toma los listados de Ver y Hacer con coordenadas. Si la guía en español no ubica ninguno, prueba la inglesa. Las ciudades enormes de Wikivoyage (Buenos Aires, Tokio) reparten sus listados en artículos por barrio y quedan sin itinerario.
  - Las ordena por popularidad: la cantidad de Wikipedias y proyectos con artículo sobre el lugar (sitelinks de Wikidata). Sin entidad o sin respuesta de Wikidata vale 0 y manda el orden de la guía.
  - Elige hasta 4 por día. Cada día arranca por la más popular que queda y suma las más cercanas a su grupo según las distancias de PostGIS (`ST_DistanceSphere`); dentro del día el recorrido va a la parada más cercana. Informa los km en línea recta entre paradas.
  - Responde 503 si la guía no responde, para no confundir la caída con «sin atracciones».
- `GET /api/destinos/:iata/precios[?origen=IATA]` (RF-04.1) da el precio más bajo de ida y vuelta por mes, en USD, desde `origen` (EZE si no se indica), del más barato al más caro. Sale de la Data API de Travelpayouts (lo que vieron los usuarios de Aviasales en los últimos días), así que es orientativo y puede no estar disponible al buscarlo. Necesita `TRAVELPAYOUTS_TOKEN`; sin él responde `configurado: false`. 503 si la fuente no responde.
- Responde 404 si el código no existe y 409 si es ambiguo. Cada fuente degrada por separado: la que falla queda en `null` y se nombra en `errores` (`datos`, `guia`, `portada`, `galeria`, `eventos`, `clima`, `llegadas`). Si solo faltan los promedios del clima, el bloque sigue sin «mejor época», y el resto se muestra.

| Fuente | Uso | Licencia |
|---|---|---|
| [Wikivoyage](https://es.wikivoyage.org) | Introducción y secciones. Primero en español; si no hay guía útil, en inglés, con el aviso visible. Hasta 40 listados por sección (se ven 8 y «Ver todos»). | CC BY-SA 4.0, con atribución y enlace al artículo |
| [Wikimedia Commons](https://commons.wikimedia.org) | Portada y fotos de las tarjetas (imagen de la ciudad o, si falta, banner de Wikivoyage) galería (imágenes del artículo, sin vectores, panorámicas ni miniaturas) y fotos de las atracciones (480 px). | La del archivo; se muestran autor, licencia y enlace |
| [Wikidata](https://www.wikidata.org) | Ciudad de cada aeropuerto (P931), coordenadas, enlaces a los artículos y datos prácticos, en una sola consulta SPARQL. Sitelinks de las atracciones para el itinerario. | CC0 1.0 |
| [Open-Meteo](https://open-meteo.com) | Clima actual y pronóstico (`/v1/forecast`), y reanálisis ERA5 diario (`archive-api`) para los promedios mensuales. Sin clave. | CC BY 4.0, con atribución |
| [Travelpayouts](https://www.travelpayouts.com) (Aviasales Data API) | Precio orientativo más bajo por mes (`/v1/prices/monthly`, USD), con el token en el encabezado `x-access-token`. | Términos del programa de afiliados de Travelpayouts |
| [GDACS](https://www.gdacs.org) | Sismos, ciclones, inundaciones, volcanes, sequías e incendios de los últimos 30 días o activos. Radio según severidad: 150 km (verde), 300 km (naranja), 1000 km (roja y ciclones naranjas o rojos). Las sequías cuentan por país afectado. No se muestran en el mapa. | Uso público con cita de la fuente |

**Caché (Redis, `LecturasCacheService`):**
- La guía, Wikidata (también los sitelinks del itinerario), la portada y la galería se guardan 7 días, los precios 12 horas, los eventos y el pronóstico 1 hora, y los promedios mensuales del clima 30 días. Las llegadas se guardan 5 minutos y se invalidan con el dominio de métricas o catálogo.
- «Sin guía» o «sin ciudad» solo se guarda si la fuente lo confirmó, y por 1 día.
- Un fallo (caída, 5xx, 429) nunca se guarda como ausencia. Se recuerda entre 1 y 15 minutos (Retry-After si la fuente lo envía) para no insistir.
- El cliente HTTP no reintenta: un 429 pausa ese host hasta que vence la espera.

La página no funciona sin conexión: la PWA no guarda `/destinos`, y la API nunca se cachea en el dispositivo.

## 5. Estructura del Repositorio

```text
.
├── backend/                   # API REST y servicios de dominio en NestJS
│   ├── prisma/
│   │   ├── contract.prisma    # Contrato Prisma 8 de PostgreSQL y PostGIS
│   │   └── migrations/        # Migraciones versionadas e instantáneas del contrato
│   ├── src/
│   │   ├── catalogo/          # Entidades sin movimiento: aerolíneas, aeropuertos, países, rutas y su dominio/
│   │   ├── operaciones/       # Hechos con movimiento: vuelos y OTP (política, publicación, lectura del mapa) y su dominio/
│   │   ├── ingesta/           # Mecánica genérica: CicloEjecucion, ejecuciones, RegistroEjecutores, procesos y servicios
│   │   ├── proveedores/       # Una carpeta por fuente (oag, bts, anac, anac-brasil, eurocontrol, catalogos) + comun/ (HTTP y política de fuentes)
│   │   ├── turismo/           # Módulo turístico: adaptadores (Wikimedia, Open-Meteo, GDACS, Travelpayouts), itinerario y /destinos
│   │   ├── acceso/            # Autenticación JWT y usuarios
│   │   ├── infraestructura/   # PostgreSQL (postgres/), Redis (redis/), colas, caché de lecturas (cache/) y salud
│   │   ├── common/            # Pipe de validación, filtros e interceptores globales, seguridad y respuestas de Swagger
│   │   ├── app.module.ts
│   │   └── main.ts
│   ├── package.json
│   └── tsconfig.json
├── frontend/                  # Aplicación web en Nuxt 4
│   ├── app/
│   │   ├── assets/            # Hojas de estilo y tokens de diseño Tailwind v4
│   │   ├── features/          # Un directorio por feature: components/, composables/, services/, utils/
│   │   │   ├── auth/          # Sesión y formulario de acceso administrativo
│   │   │   ├── catalog/       # Administración de aeropuertos, aerolíneas y rutas
│   │   │   ├── etl/           # Servicios ETL, asistente y supervisión de colas
│   │   │   ├── indicators/    # Paneles de indicadores ANAC y EUROCONTROL
│   │   │   ├── map/           # Canvas WebGL (MapLibre + Deck.gl), HUD, búsqueda y paneles de rutas
│   │   │   ├── metricas/      # Resumen de la red: OTP-15 del último período publicado
│   │   │   ├── oag/           # Panel de la carga mensual de OAG
│   │   │   ├── otp/           # Puntualidad OTP-15 y su lectura
│   │   │   └── turismo/       # Ficha de destino, itinerario y precios
│   │   ├── layouts/           # Plantillas de diseño (hero-split, admin)
│   │   ├── middleware/        # Protección de las rutas /admin
│   │   ├── pages/             # Rutas de la aplicación (/, /explorar, /destinos, /admin, /login)
│   │   ├── shared/            # Componentes, composables, tipos y utilidades compartidos
│   │   └── app.vue
│   ├── nuxt.config.ts
│   └── package.json
├── .github/workflows/         # CI/CD: calidad.yml (Quality Gate) e imagenes.yml (imágenes y despliegue)
├── deploy/                    # Producción: docker-compose.prod.yml, Caddyfile y scripts de la VM
├── docker-compose.yml         # PostgreSQL (PostGIS) y Redis de desarrollo
├── docker-compose.test.yml    # Entorno aislado de las e2e (otros puertos, datos en tmpfs)
├── AGENTS.md                  # Guardrails técnicos, gobernanza Git y Quality Gate
├── docs/
│   ├── api.md                 # Guía de la API (complementa /api/docs)
│   ├── decisiones/            # Registro de decisiones de arquitectura (ADR)
│   └── diagrams/              # Diagramas Mermaid (01 a 07)
└── README.md                  # Documentación principal del repositorio
```

## 6. Requisitos de Infraestructura

Para ejecutar el entorno local se requiere disponer de:

- Node.js 24.11+ LTS (también compatible con 22.18+).
- Docker y Docker Compose.
- Gestor de paquetes npm versión 10.x o superior.

## 7. Instalación y Puesta en Marcha

### 7.1 Servicios de Base de Datos y Caché

Iniciar los contenedores de PostgreSQL (con soporte PostGIS) y Redis definidos en Docker Compose:

```bash
docker compose up -d
```

Los servicios quedarán operativos en los siguientes puertos:

- PostgreSQL (PostGIS): `localhost:5432`
- Redis: `localhost:6379`

### 7.2 Configuración y Ejecución del Backend

1. Acceder al directorio del backend:

```bash
cd backend
```

1. Instalar dependencias del proyecto:

```bash
npm install
```

1. Crear el archivo de variables de entorno `.env` en la raíz de `backend/`. [`backend/.env.example`](backend/.env.example) lista todas las variables que se validan al arrancar; lo mínimo es:

```env
DATABASE_URL="postgresql://dev_user:dev_password@localhost:5432/flywise_db?schema=public"
PORT=3001
REDIS_HOST=localhost
REDIS_PORT=6379
JWT_SECRET=clave_secreta_jwt_de_desarrollo
```

La ingesta OAG usa `OAG_SUBSCRIPTION_KEY` en ese mismo archivo. `OAG_PAGE_SIZE`
controla el parámetro `Limit` y vale 10 por defecto. Para probar 100 filas por
página, configurar `OAG_PAGE_SIZE=100` según el plan de OAG y reiniciar el
backend. `OAG_MIN_REQUEST_INTERVAL_MS` configura en Redis la separación mínima
entre peticiones de la misma suscripción. Por defecto vale 6100: el plan gratuito
admite 10 peticiones por minuto, y cada HTTP 429 consume uno de los 5 intentos
de la ejecución. Reducirlo solo con un plan que permita más; 0 lo desactiva. La
pausa compartida por `Retry-After` ante un 429 se aplica siempre. Si la espera es
de hasta 2 minutos, se repite la misma página (hasta 3 veces) sin consumir un
intento de la ejecución.

`OAG_MONTHLY_CALL_LIMIT` (1000 por defecto, el plan gratuito; 0 no limita) es el
presupuesto de llamadas por período de facturación. Cada petición enviada lo consume,
aunque OAG la rechace, y el contador vive en Redis por suscripción. Un 403 de OAG
por cuota agotada ("Out of call volume quota") marca el presupuesto como agotado
en lugar de tratarse como credencial rechazada. Si se usaron llamadas fuera del
sistema, corregir el consumo del mes con `PATCH /api/administracion/oag/consumo`
(`{ "usadas": 212 }`, solo ADMIN); `GET` en la misma ruta lo informa.

Si el presupuesto se agota a mitad de una carga, se publica lo leído: el tramo en
curso queda **parcial** y los siguientes, **sin cuota**. La carga solo falla si no llegó a
leer ningún tramo.

Ante otros fallos se publican los tramos completos y los demás quedan
**interrumpidos**: una respuesta ilegible salta solo ese tramo (tres seguidas cortan
la carga) y un fallo transitorio corta cuando se agotan los intentos. **Detener y
publicar lo leído** (Cargas → OAG → Historial) deja de llamar a OAG y publica,
aunque la carga esté esperando que se renueve la cuota. **Reintentar**
una carga incompleta retoma el avance guardado, sin volver a gastar cuota en lo ya
leído, mientras el trabajo siga en la cola. Una publicación BTS u otra fuente no se
pisa sin autorizar el cambio de fuente.

**Mes de una carga manual.** El servicio no guarda un mes: se elige al ejecutarlo
(`periodo` en `POST /api/etl/procesos/:id/ejecutar`). Sin elegirlo, y en los disparos
programados, BTS toma el último mes publicado y OAG el último mes cerrado.

**Carga mensual.** El servicio OAG de sistema muestrea el último mes cerrado en
lugar de leerlo entero: hasta 300 rutas dirigidas con una página en cada una de
tres fechas (3 llamadas, unos 30 vuelos). Si un día tiene más vuelos que la página,
las fechas siguientes se leen desde las 12:00 y las 17:00 para no medir solo la
mañana. Las elige por popularidad (aerolíneas
que operan la ruta y conexiones de sus aeropuertos), de ida y vuelta, con 20 % de
rutas entre regiones y el resto América 30, Europa 25, Asia 20, África 15 y Oceanía
10; omite los domésticos de EE. UU., que publica el BTS, y las rutas desde, hacia o dentro
de Brasil, que publica ANAC Brasil. Los tramos guardados en el
servicio son rutas fijas: se cargan primero. Una ruta sin ningún vuelo con estado se
abandona en la primera página, no se reintenta por tres meses y la reemplaza la
siguiente.

Cada lote de 10 rutas es una ejecución que se publica al terminar, y se encadenan
durante tandas de 30 minutos: el día 7 a la 1, 2, 3, 4, 5 y 6 h de Argentina
(`0 1-6 7 * *`; en una base existente, ajustar la programación desde Servicios).
«Importar», en el panel de OAG, y «Cargar mes», en Cargas, abren una tanda con lo que falta. La tanda se corta al detenerla, si
OAG pide una espera larga (publica lo leído) o al llegar a las 100 llamadas de
reserva para pedidos manuales. En los últimos 3 días antes de la renovación, una tanda
usa también esa reserva y puede pasar de 300 rutas, porque lo que no se gasta se pierde.
`OAG_QUOTA_RENEWAL_DAY` (1 por defecto) es el día en
que se renueva la cuota. `GET /api/administracion/oag/campania` (solo ADMIN)
informa lo cubierto del mes. Un tramo pedido a mano se sigue leyendo entero.

El top de rutas del mapa usa el mismo orden de popularidad y proporciones.

1. Crear o actualizar el esquema (usa `DATABASE_URL` de `.env`, o la URL que se pase como argumento):

```bash
npm run db:migrar
# o, para otra base: npm run db:migrar -- postgresql://usuario:clave@localhost:5432/otra_base
```

Aplica las migraciones pendientes de `backend/prisma/migrations/` y verifica el resultado. Sirve para una base vacía y para una existente, se puede repetir y no siembra datos: los servicios de sistema se crean al arrancar el backend. Hay que correrlo después de cada `git pull` que traiga migraciones.

Para cambiar el esquema: editar `prisma/contract.prisma`, generar con `npm run db:migracion -- <nombre>`, revisar y aplicar con `npm run db:migrar`.



Prisma 8 está fijado a las versiones RC del lockfile. La primera migración (`base`) corresponde al esquema que instalaban las versiones anteriores, así que esas bases se actualizan sin recrearse.

El ETL importa países y aeropuertos desde OurAirports, y aerolíneas y rutas desde OpenFlights, por HTTPS con streams y upsert; las rutas resuelven sus extremos contra los aeropuertos de OurAirports por IATA/ICAO. El constructor y el monitoreo consultan la API real. La puntualidad OTP-15 se publica a partir de las operaciones de OAG, BTS y ANAC Brasil; sin métrica publicada el mapa muestra "Sin datos". No se cargan datos de muestra ni se crea un administrador automáticamente.

**Monitoreo y métricas (solo ADMIN).** `GET /api/etl/monitoreo/stream` es un stream SSE que emite cada 2 s un evento `instantanea` con los conteos de trabajos por cola (en espera, activos, completados, fallidos y demorados, más si la cola está pausada) y las ejecuciones en curso con su avance real; las colas se leen de Redis, sin depender de dónde corran los workers. Como `EventSource` no envía `Authorization`, el cliente lo consume con `fetch` y el JWT va por encabezado (`curl -N -H "Authorization: Bearer <jwt>" -H "Accept: text/event-stream" …`). `GET /api/administracion/estadisticas` devuelve los totales del sistema, el aporte por fuente y la latencia p50/p95 por endpoint (últimas 500 respuestas correctas de cada ruta plantilla, guardadas en Redis con vigencia de 7 días). `GET /api/administracion/oag/estado` informa si OAG tiene credencial, si está pausado y la espera de cuota. `GET /api/etl/procesos` agrega `proximaEjecucion` y `GET /api/etl/historial`, `progresoPercent` y `conAdvertencias` (completada, pero con más del 25 % de las filas descartadas). Los totales incluyen `paises`.

**Orden de carga.** Países → aeropuertos → aerolíneas → rutas. La carga de rutas falla si todavía no hay aeropuertos, y una carga de catálogo que descarta todas sus filas queda fallida. OurAirports se crea pausado: hay que reanudarlo (o usar «Reanudar y ejecutar») en la primera instalación.

1. Iniciar el servidor de desarrollo:

```bash
npm run start:dev
```

La API estará disponible en `http://localhost:3001/api`.

#### API y worker en procesos separados (RNF-04)

Por defecto (`FLYWISE_ROL=todo`) un solo proceso atiende HTTP y ejecuta los procesadores de BullMQ; es lo que usan el desarrollo local y las e2e. En producción conviene separarlos para que una carga masiva no compita con las lecturas públicas:

```bash
# Terminal 1: API (HTTP y encolado; no registra procesadores)
FLYWISE_ROL=api npm run start:prod       # desarrollo: FLYWISE_ROL=api npm run start:dev
# Terminal 2: worker (contexto Nest sin HTTP)
npm run start:worker                      # desarrollo: npm run start:worker:dev
```

El rol se lee de `FLYWISE_ROL` (`api`, `worker` o `todo`) exportada en el entorno o definida en `.env`; `main-worker.ts` fija `worker` por sí mismo. Ambos procesos comparten `DATABASE_URL`, Redis y `ETL_UPLOAD_DIR`. El worker es el único dueño de lo que debe ejecutarse una sola vez: procesadores de las colas (catálogos, BTS, OAG, ANAC, ANAC Brasil, EUROCONTROL y `calentar-cache`), `upsertJobScheduler` de los crons, siembra de servicios de sistema, recuperación de ejecuciones y borrado de las colas retiradas (`COLAS_RETIRADAS`) al arrancar. La API solo registra las colas para encolar; reprogramar un servicio desde el panel sigue llamando `upsertJobScheduler` desde la API (es un upsert idempotente). Arrancar el worker al menos una vez en una base nueva: sin él no se siembran los servicios de sistema. Se pueden levantar varios workers: las colas procesan con concurrencia global 1.

#### Calentamiento de la caché de lecturas

Cada publicación (métricas o catálogo) sube la generación de la caché y, después del `INCR`, encola un job `calentar-cache` (jobId `calentar-<dominio>-<generación>`, espera de 1 s para agrupar ráfagas, 3 intentos con backoff exponencial). El worker lo ejecuta, salvo que una invalidación posterior lo haya sustituido, y precalcula `/rutas/globales` (`mode=global` sin filtros, Top 10/20/50/100), `/metricas/mapa/opciones` y `/metricas/resumen`, registrando claves, filas y duración. Para sumar una lectura, agregarla a `CalentadorLecturasMapa.lecturas()` (`backend/src/catalogo/rutas/calentador-lecturas-mapa.ts`) o registrar otra en `RegistroCalentadores`. El TTL de 120 s sigue acotando la antigüedad si se pierde un aviso; el calentamiento no se repite al vencer el TTL.

#### Rendimiento de lecturas públicas (RNF-01)

Umbral: **p95 < 500 ms** en las lecturas públicas del mapa. `InterceptorTiempoRespuesta` avisa en el log las que superan 150 ms. Para medirlo, con la API en marcha:

```bash
npm run bench:lecturas -- http://localhost:3001/api 40   # URL base y repeticiones
```

Solo hace GET; reporta la primera petición ("frío": caché vacía) y p50/p95 en caliente, secuencial y con 20 concurrentes, para `/metricas/mapa/opciones`, `/metricas/resumen` y `/rutas/globales` (Top 50 y 100).

Resultados (API con `FLYWISE_ROL=api` sobre una copia del catálogo de desarrollo: 36 562 rutas y 48 085 aeropuertos, sin métricas OTP publicadas; PostgreSQL y Redis locales en Docker; 40 repeticiones):

| Lectura | Sin calentar: frío | p95 secuencial | p95 con 20 concurrentes | Calentada: primera petición |
| --- | --- | --- | --- | --- |
| `/metricas/mapa/opciones` | 158 ms | 4,2 ms | 19,6 ms | 42,7 ms |
| `/rutas/globales` Top 50 | 1 277 ms | 5,0 ms | 22,2 ms | 5,9 ms |
| `/rutas/globales` Top 100 | 1 010 ms | 7,3 ms | 31,3 ms | 5,1 ms |

Con la caché caliente todas cumplen holgadamente. Una lectura **sin caché** de `/rutas/globales` supera 500 ms con ese volumen (≈1 s): es lo que el calentamiento evita tras una publicación (el trabajo de calentar las cinco claves tardó 2,9 s en el worker, fuera de la ruta de las peticiones), pero la primera lectura tras vencer el TTL de 120 s sin publicaciones, o con Redis caído, sigue pagándola. Con solo los fixtures de pruebas (4 rutas) la latencia es de milisegundos y no es representativa; los números dependen del volumen y del hardware.

### 7.3 Configuración y Ejecución del Frontend

1. Acceder al directorio del frontend en una nueva terminal:

```bash
cd frontend
```

1. Instalar dependencias del cliente:

```bash
npm install
```

1. Iniciar el servidor de desarrollo de Nuxt:

```bash
npm run dev
```

La aplicación web estará disponible en `http://localhost:3000`.

Verificación del cliente: `npm run lint` (ESLint de `@nuxt/eslint`, sin warnings), `npm run typecheck` (`vue-tsc`; TypeScript queda fijado en 6.0 porque la 7 no es compatible con `vue-tsc` ni `typescript-eslint`), `npm run check:arquitectura` (reglas de capas y tamaño de archivos) y `npm test`.

PWA: `@vite-pwa/nuxt` genera en el build el manifiesto (`/manifest.webmanifest`, íconos en `public/pwa-*.png`) y el service worker (`/sw.js`), que precachea el shell (JS, CSS, fuentes, íconos y estilos del mapa) y guarda las páginas visitadas con NetworkFirst. La API (`/api/**`) nunca se cachea. Sin conexión se muestra un aviso, y cuando hay una versión nueva se ofrece actualizar. En desarrollo (`npm run dev`) el service worker está desactivado; para probarlo, `npm run build` y `node .output/server/index.mjs`. Requiere HTTPS (o `localhost`).

Para cargar el catálogo desde el panel de servicios, ejecutá en orden: OurAirports países, OurAirports aeropuertos, OpenFlights aerolíneas y OpenFlights rutas. Las cuentas existentes se conservan.

No hay registro público de cuentas: `POST /usuarios` exige un usuario `ADMIN`, así que el primer administrador se crea con un script (desde `backend/`, después de `npm run build`):

```bash
npm run db:admin -- --correo admin@ejemplo.com
```

La contraseña se pide por consola sin mostrarse, o se toma de `FLYWISE_ADMIN_CONTRASENA` (útil en despliegues); nunca se pasa como argumento. Aplica las mismas reglas que `POST /usuarios` (correo válido y normalizado, contraseña de 8 caracteres a 72 bytes, hash bcrypt) y falla si el correo ya existe. Usa la `DATABASE_URL` del `.env`.

Sesión: el token de acceso vence según `JWT_EXPIRES_IN` (15 min por defecto) y se renueva con el refresco rotativo en cookie httpOnly. `iniciar-sesion` y `renovar` admiten 10 intentos por minuto por IP y ruta; al superarlos responden 429.


### Logs del backend

`LOG_LEVEL` admite `error`, `warn`, `info` y `debug`; sin valor es `debug` en desarrollo e `info` con `NODE_ENV=production`.

| Nivel | Qué registra |
| --- | --- |
| INFO | Operaciones de negocio terminadas: escrituras HTTP, sesiones, trabajos y ejecuciones (con filas y duración) |
| DEBUG | Detalle técnico: lecturas HTTP, 4xx esperables, barridos periódicos, caché, llamadas externas |
| WARN | Anomalías recuperables: reintentos, 401/403/429, latencia alta, datos no disponibles |
| ERROR | Operaciones fallidas: 5xx, trabajos sin más intentos, publicaciones fallidas |

Cada línea lleva una etiqueta (`[INGESTA]`, `[JOB BULLMQ]`, `[MAPA]`, `[ADMIN]`, `[ACCESO]`, `[CATALOGO]`, `[CACHE]`, etc.) y, si pertenece a una petición o a un trabajo, su correlación (`(req 1a2b3c4d)`, `(job 42)`). `src/common/logging` sanitiza todo mensaje: sin SQL, cuerpos JSON, tokens, credenciales ni correos. Las etiquetas por contexto están en `etiquetas.ts`; un `Logger` nuevo debe agregarse allí.

### Pruebas E2E del backend

Las e2e escriben y confirman datos, así que nunca corren contra la base de desarrollo: `test/setup-e2e.ts` exige `FLYWISE_TEST_DATABASE_URL` y la usa como `DATABASE_URL`.

La forma recomendada es el entorno aislado de `docker-compose.test.yml`. Levanta un PostgreSQL/PostGIS en el puerto 5433 y un Redis en el 6380, ambos en memoria, sin tocar `flywise_db` ni las colas de desarrollo. Desde `backend/`:

```bash
npm run test:e2e:entorno                      # prepara el entorno y corre toda la suite
npm run test:e2e:entorno -- test/bts.e2e-spec.ts   # solo algunos archivos
npm run test:entorno:levantar                 # solo prepara (para correr jest a mano)
npm run test:entorno:detener                  # detiene y descarta el entorno
```

El esquema se instala una vez en la base plantilla `flywise_plantilla` y se reinstala solo cuando cambian `prisma/contract.prisma`, las migraciones o su script. Cada corrida clona `flywise_test` desde la plantilla y vacía Redis en pocos segundos. Solo requiere Docker: `psql` corre dentro del contenedor.

Alternativa manual, con una base descartable en el PostgreSQL de desarrollo:

```bash
createdb -h localhost -U dev_user flywise_test
npm run db:migrar -- postgresql://dev_user:dev_password@localhost:5432/flywise_test
export FLYWISE_TEST_DATABASE_URL=postgresql://dev_user:dev_password@localhost:5432/flywise_test
npm run test:e2e
```

Las suites de catálogo usan un catálogo sintético versionado en `test/fixtures/catalogo/` (países y aeropuertos con forma OurAirports, aerolíneas y rutas con forma OpenFlights); no requieren descargar datos reales.

## 8. Despliegue en Azure (VM única, HTTPS)

Una VM Ubuntu 24.04 `Standard_B2ats_v2` (1 GB) con los puertos 22, 80 y 443 abiertos y un nombre DNS configurado ejecuta `deploy/docker-compose.prod.yml`: PostGIS, Redis, API con worker en un proceso (`FLYWISE_ROL=todo`), Nuxt y Caddy, que gestiona el certificado. Las imágenes las construye GitHub Actions (`.github/workflows/imagenes.yml`), se publican en `ghcr.io` y se despliegan solas al hacer push a `main` (ver más abajo).

Primera puesta en marcha:

```bash
# En la máquina local
scp -i <clave.pem> -r deploy <usuario-vm>@<dominio>:

# En la VM
bash deploy/preparar-vm.sh          # y volver a entrar por SSH
cd deploy
cp .env.example .env && nano .env   # dominio y secretos
docker login ghcr.io -u <usuario>   # solo si los paquetes son privados (token con read:packages)
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d postgres redis
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml exec api npm run db:admin -- --correo <correo>
```

Después, desde `/admin` (Cargas), ejecutar los catálogos y luego BTS.

### Integración y despliegue continuos

| Workflow | Disparo | Qué hace |
| --- | --- | --- |
| `.github/workflows/calidad.yml` | push a `develop` o manual | Quality Gate: backend (build, lint, unitarias), e2e del backend con `npm run test:e2e:entorno` (PostGIS y Redis de `docker-compose.test.yml`) y frontend (build, lint, typecheck, arquitectura, pruebas). |
| `.github/workflows/imagenes.yml` | push a `main` o manual | Corre `calidad.yml`; si pasa, construye `flywise-api` y `flywise-web` y las publica en `ghcr.io` con las etiquetas `:<sha del commit>` y `:latest`; luego despliega. |

El job `desplegar` (solo en `main`) copia por SSH `docker-compose.prod.yml`, `actualizar.sh` y `Caddyfile` a `~/deploy/` en la VM (nunca su `.env`), ejecuta `FLYWISE_TAG=<sha> bash deploy/actualizar.sh` y comprueba `https://<VM_HOST>/api/salud` durante hasta 5 minutos. Dos despliegues nunca corren a la vez.

Secrets del repositorio (Settings → Secrets and variables → Actions):

| Secret | Valor |
| --- | --- |
| `VM_HOST` | Nombre DNS de la VM (el mismo de `DOMINIO`: también se usa para verificar `/api/salud` por HTTPS). |
| `VM_USER` | Usuario SSH de la VM. |
| `VM_SSH_KEY` | Clave privada de un par dedicado a CI (`ssh-keygen -t ed25519 -f flywise-ci -N ""`); su `.pub` va en `~/.ssh/authorized_keys` de la VM. |

Si los paquetes de `ghcr.io` son privados, la VM necesita `docker login ghcr.io` (ver arriba) para poder descargarlos.

`actualizar.sh` descarga las imágenes de la etiqueta `FLYWISE_TAG` (`latest` si no se indica), respalda la base en `~/respaldos/` (conserva los 3 últimos), aplica las migraciones y reinicia. Si la migración falla, la versión anterior sigue en marcha. Para actualizar a mano desde la VM: `bash deploy/actualizar.sh`.

### Vuelta atrás

Cada despliegue queda identificado por el SHA del commit. Para volver al anterior, en la VM:

```bash
FLYWISE_TAG=<sha anterior> bash deploy/actualizar.sh
```

El SHA de cada despliegue figura en la pestaña Actions o en `git log main`. Si la versión que se retira agregó migraciones, restaurar antes el respaldo previo con la API detenida (la imagen anterior no conoce esas migraciones):

```bash
cd deploy
docker compose -f docker-compose.prod.yml stop api web
docker compose -f docker-compose.prod.yml exec -T postgres pg_restore -U flywise -d flywise_db --clean --if-exists < ~/respaldos/<archivo>.dump
FLYWISE_TAG=<sha anterior> bash actualizar.sh
```

### Respaldo manual (semana de la demo)

Los respaldos automáticos viven en el mismo disco de la VM. Antes de la demo, o después de una carga importante, conviene guardar una copia fuera:

```bash
# En la VM
cd deploy
docker compose -f docker-compose.prod.yml exec -T postgres pg_dump -U flywise -Fc flywise_db > ~/respaldos/flywise_manual_$(date +%Y%m%d).dump

# En la máquina local
scp -i <clave.pem> <usuario-vm>@<dominio>:respaldos/flywise_manual_*.dump .
```

Se restaura con el `pg_restore` de la sección anterior.

Para probar las imágenes localmente: `docker build -t flywise-api backend/` y `docker build --build-arg FLYWISE_API_URL=http://127.0.0.1:3001 -t flywise-web frontend/`.
