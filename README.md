# FlyWise: Sistema de Inteligencia de Vuelos Comerciales y Exploración de Rutas

## 1. Descripción General

FlyWise es una plataforma orientada al análisis de confiabilidad operativa en la aviación comercial y a la visualización interactiva de redes globales de transporte aéreo.

El sistema proporciona a los usuarios finales información sobre la puntualidad histórica de vuelos mediante el estándar internacional OTP-15, desglosada por tramo y aerolínea, a través de un mapa interactivo. Asimismo, incluye un módulo de administración para la orquestación, ingestión y supervisión de pipelines ETL asíncronos sobre conjuntos de datos abiertos del sector aeronáutico.

### Objetivos del Sistema

- Proveer análisis cuantitativo de la puntualidad histórica, cancelaciones y demoras promedio por par de conexión y operador aéreo.
- Renderizar redes geoespaciales a escala global con codificación visual por desempeño operativo mediante capas aceleradas por GPU a 60 FPS.
- Ejecutar procesos de extracción, transformación y carga (ETL) de conjuntos de datos masivos de forma asíncrona.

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

### Codificación Semántica de Rutas

La representación visual de los arcos de vuelo refleja el desempeño histórico del tramo:

- Verde (Puntualidad Alta): OTP-15 superior al 85%.
- Amarillo (Puntualidad Moderada): OTP-15 entre el 60% y el 85%.
- Rojo (Puntualidad Deficiente / Alta Demora): OTP-15 inferior al 60%.

### Modelo Analítico y Clave de Agregación

El [contrato de Prisma](backend/prisma/contract.prisma) describe entidades y restricciones; el [diagrama de dominio](docs/diagrams/02-dominio.mermaid) muestra su estructura. La documentación interactiva de la API está disponible en `/api/docs`.

Las cuentas ADMIN pueden administrar aeropuertos, aerolíneas y rutas desde `/admin/aeropuertos`, `/admin/aerolineas` y `/admin/rutas`. Las operaciones y sus métricas son de solo lectura: los metadatos de edición manual se retiraron.

Las consultas analíticas de rendimiento operan sobre la tupla:

```text
(Aeropuerto Origen, Aeropuerto Destino, Aerolínea Operadora, Periodo Temporal)
```

### Fuentes de Datos Abiertas

- **OurAirports:** Catálogo geoespacial de aeropuertos, códigos IATA e ICAO, coordenadas geográficas bajo estándar WGS 84 (SRID 4326), elevación y país.
- **OpenFlights:** Mapeo de rutas globales, pares de conexión y aerolíneas activas.
- **BTS TranStats** (Bureau of Transportation Statistics): Métricas mensuales de operaciones por ruta y aerolínea (vuelos, demoras y cancelaciones) con las que se publica la puntualidad OTP-15.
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
- **Fachadas:** `ProcesosService`, `BtsService`, `OagService`, `RutasService` y `OtpService` solo delegan en piezas con una responsabilidad (programación, historial, recuperación, consultas, repositorios). Los controladores y las URLs, colas y trabajos no cambian.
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
- **Tooltips Dinámicos:** Inspección en tiempo real de arcos y nodos aeroportuarios con cálculo instantáneo de distancias ortodrómicas en kilómetros y millas náuticas, junto con coordenadas geográficas en formato SRID 4326.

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

Páginas públicas `/destinos` (índice) y `/destinos/[iata]` (ficha). Se llega desde el botón «Explorar destino» de la tarjeta del par en el mapa, la paleta de comandos (⌘K) y el ítem «Destinos» del menú. Una ciudad agrupa sus aeropuertos del catálogo: mismo país y mismo nombre de ciudad sin tildes, mayúsculas ni aclaraciones entre paréntesis (EZE y AEP son Buenos Aires). Cualquier IATA de la ciudad abre la misma ficha.

- `GET /api/destinos?q=` busca ciudades por nombre (sin tildes) o IATA, con el IATA exacto primero. `GET /api/destinos/destacados` lista las 12 ciudades con más rutas.
- `GET /api/destinos/:iata[?origen=IATA]` arma la ficha:
  - Introducción, portada con atribución y las secciones Ver, Hacer, Comer, Salir, Comprar y Seguridad, con coordenadas para el mapa de atracciones.
  - Datos prácticos: moneda, idiomas, huso horario, enchufes y prefijo telefónico.
  - Eventos naturales cercanos.
  - «Llegar en avión»: las llegadas directas con el OTP-15 del último mes publicado. `origen` destaca el par que se venía mirando en el mapa.
- Responde 404 si el código no existe y 409 si es ambiguo. Cada fuente degrada por separado: la que falla queda en `null` y se nombra en `errores` (`datos`, `guia`, `portada`, `eventos`, `llegadas`), y el resto se muestra.

| Fuente | Uso | Licencia |
|---|---|---|
| [Wikivoyage](https://es.wikivoyage.org) | Introducción y secciones. Primero en español; si no hay guía útil, en inglés, con el aviso visible. Hasta 40 listados por sección (se ven 8 y «Ver todos»). | CC BY-SA 4.0, con atribución y enlace al artículo |
| [Wikimedia Commons](https://commons.wikimedia.org) | Portada (banner de Wikivoyage o imagen de la ciudad). | La del archivo; se muestran autor, licencia y enlace |
| [Wikidata](https://www.wikidata.org) | Ciudad de cada aeropuerto (P931), coordenadas, enlaces a los artículos y datos prácticos, en una sola consulta SPARQL. | CC0 1.0 |
| [GDACS](https://www.gdacs.org) | Sismos, ciclones, inundaciones, volcanes, sequías e incendios de los últimos 30 días o activos. Radio según severidad: 150 km (verde), 300 km (naranja), 1000 km (roja y ciclones naranjas o rojos). Las sequías cuentan por país afectado. No se muestran en el mapa. | Uso público con cita de la fuente |

**Caché (Redis, `LecturasCacheService`):**
- La guía, Wikidata y la portada se guardan 7 días, y los eventos 1 hora. Las llegadas se guardan 5 minutos y se invalidan con el dominio de métricas o catálogo.
- «Sin guía» o «sin ciudad» solo se guarda si la fuente lo confirmó, y por 1 día.
- Un fallo (caída, 5xx, 429) nunca se guarda como ausencia. Se recuerda entre 1 y 15 minutos (Retry-After si la fuente lo envía) para no insistir.
- El cliente HTTP no reintenta: un 429 pausa ese host hasta que vence la espera.

La página no funciona sin conexión: la PWA no guarda `/destinos`, y la API nunca se cachea en el dispositivo.

## 5. Estructura del Repositorio

```text
.
├── backend/                   # API REST y servicios de dominio en NestJS
│   ├── prisma/
│   │   └── contract.prisma    # Contrato Prisma 8 de PostgreSQL y PostGIS
│   ├── src/
│   │   ├── catalogo/          # Entidades sin movimiento: aerolíneas, aeropuertos, países, rutas y su dominio/
│   │   ├── operaciones/       # Hechos con movimiento: vuelos y OTP (política, publicación, lectura del mapa) y su dominio/
│   │   ├── ingesta/           # Mecánica genérica: CicloEjecucion, ejecuciones, RegistroEjecutores, procesos y servicios
│   │   ├── proveedores/       # Una carpeta por fuente (oag, bts, anac, eurocontrol, catalogos) + comun/ (HTTP y política de fuentes)
│   │   ├── turismo/           # Módulo turístico: adaptadores de Wikimedia y GDACS, dominio y /destinos
│   │   ├── acceso/            # Autenticación JWT y usuarios
│   │   ├── infraestructura/   # PostgreSQL (postgres/), Redis (redis/), colas, caché de lecturas (cache/) y salud
│   │   ├── common/            # Pipe de validación, filtros e interceptores globales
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
│   │   │   ├── indicators/    # Indicadores externos de EUROCONTROL
│   │   │   ├── map/           # Canvas WebGL (MapLibre + Deck.gl), HUD, búsqueda y paneles de rutas
│   │   │   └── otp/           # Puntualidad OTP-15 y su lectura
│   │   ├── layouts/           # Plantillas de diseño (hero-split, admin)
│   │   ├── pages/             # Rutas de la aplicación (/, /explorar, /admin, /login)
│   │   ├── shared/            # Componentes reutilizables, modales y utilidades
│   │   ├── types/             # Definiciones de tipos TypeScript de dominio
│   │   └── app.vue
│   ├── nuxt.config.ts
│   └── package.json
├── docker-compose.yml         # Configuración de contenedores PostgreSQL (PostGIS) y Redis
├── AGENTS.md                  # Guardrails técnicos, gobernanza Git y Quality Gate
├── docs/diagrams/             # Diagramas Mermaid de capas, clases, dominio y carga/publicación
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

1. Crear el esquema en una base vacía con un solo comando (usa `DATABASE_URL` de `.env`, o la URL que se pase como argumento):

```bash
npm run db:instalar
# o, para otra base: npm run db:instalar -- postgresql://usuario:clave@localhost:5432/otra_base
```

El script (`scripts/instalar-db.sh`) instala PostGIS (`prisma/extensiones.sql`), emite el contrato, crea las tablas con `prisma db init`, agrega lo que el contrato no expresa (`prisma/restricciones.sql`: unicidades `NULLS NOT DISTINCT` de ofertas y publicaciones) y verifica la firma con `prisma db verify`. No siembra datos: los servicios de sistema se crean al arrancar el backend.

El esquema genérico (servicios, ejecuciones y publicaciones comunes a todos los proveedores; dominio normalizado de países, aeropuertos, aerolíneas y rutas) es una línea base nueva: no hay ruta de actualización desde el esquema anterior. Para pasar una base existente, exportar los usuarios (`\copy usuarios TO 'usuarios.csv' CSV HEADER`), recrear la base vacía (`DROP DATABASE` / `CREATE DATABASE`), ejecutar `npm run db:instalar`, reimportar los usuarios (`\copy usuarios FROM 'usuarios.csv' CSV HEADER`), vaciar las colas de Redis y volver a ingerir desde el panel. La vuelta atrás es la operación inversa con la versión anterior del código y un respaldo previo (`pg_dump`) de la base. Los cambios de esquema posteriores se aplicarán con scripts incrementales en `backend/prisma/changes/` (`AAAAMMDD_<nombre>.sql`, transaccionales); la carpeta se crea con el primero, porque hoy no hay ninguno.

Prisma 8 está fijado a las versiones RC del lockfile. Se parte del contrato actual, sin historial de migraciones. El arranque requiere `psql`.

El ETL importa países y aeropuertos desde OurAirports, y aerolíneas y rutas desde OpenFlights, por HTTPS con streams y upsert; las rutas resuelven sus extremos contra los aeropuertos de OurAirports por IATA/ICAO. El constructor y el monitoreo consultan la API real. La puntualidad OTP-15 se publica a partir de las métricas mensuales de OAG y BTS; sin métrica publicada el mapa muestra "Sin datos". No se cargan datos de muestra ni se crea un administrador automáticamente.

**Monitoreo y métricas (solo ADMIN).** `GET /api/etl/monitoreo/stream` es un stream SSE que emite cada 2 s un evento `instantanea` con los conteos de trabajos por cola (en espera, activos, completados, fallidos y demorados, más si la cola está pausada) y las ejecuciones en curso con su avance real; las colas se leen de Redis, sin depender de dónde corran los workers. Como `EventSource` no envía `Authorization`, el cliente lo consume con `fetch` y el JWT va por encabezado (`curl -N -H "Authorization: Bearer <jwt>" -H "Accept: text/event-stream" …`). `GET /api/administracion/estadisticas` devuelve los totales del sistema, el aporte por fuente y la latencia p50/p95 por endpoint (últimas 500 respuestas correctas de cada ruta plantilla, guardadas en Redis con vigencia de 7 días). `GET /api/administracion/oag/estado` informa si OAG tiene credencial, si está pausado y la espera de cuota. `GET /api/etl/procesos` agrega `proximaEjecucion` y `GET /api/etl/historial`, `progresoPercent`.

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

El rol se lee de `FLYWISE_ROL` (`api`, `worker` o `todo`) exportada en el entorno o definida en `.env`; `main-worker.ts` fija `worker` por sí mismo. Ambos procesos comparten `DATABASE_URL`, Redis y `ETL_UPLOAD_DIR`. El worker es el único dueño de lo que debe ejecutarse una sola vez: procesadores de las colas (catálogos, BTS, OAG, ANAC, EUROCONTROL, OTP y `calentar-cache`), `upsertJobScheduler` de los crons y del barrido OTP (cada 5 s), siembra de servicios de sistema y recuperación de ejecuciones al arrancar. La API solo registra las colas para encolar; reprogramar un servicio desde el panel sigue llamando `upsertJobScheduler` desde la API (es un upsert idempotente). Arrancar el worker al menos una vez en una base nueva: sin él no se siembran los servicios de sistema. Se pueden levantar varios workers: las colas procesan con concurrencia global 1.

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


### Pruebas E2E del backend

Las e2e escriben y confirman datos, así que nunca corren contra la base de desarrollo: `test/setup-e2e.ts` exige `FLYWISE_TEST_DATABASE_URL` y la usa como `DATABASE_URL`.

La forma recomendada es el entorno aislado de `docker-compose.test.yml`. Levanta un PostgreSQL/PostGIS en el puerto 5433 y un Redis en el 6380, ambos en memoria, sin tocar `flywise_db` ni las colas de desarrollo. Desde `backend/`:

```bash
npm run test:e2e:entorno                      # prepara el entorno y corre toda la suite
npm run test:e2e:entorno -- test/bts.e2e-spec.ts   # solo algunos archivos
npm run test:entorno:levantar                 # solo prepara (para correr jest a mano)
npm run test:entorno:detener                  # detiene y descarta el entorno
```

El esquema se instala una vez en la base plantilla `flywise_plantilla` y se reinstala solo cuando cambian `prisma/contract.prisma`, las SQL de `prisma/` o el instalador. Cada corrida clona `flywise_test` desde la plantilla y vacía Redis en alrededor de un segundo. Requiere `psql` en el host.

Alternativa manual, con una base descartable en el PostgreSQL de desarrollo:

```bash
createdb -h localhost -U dev_user flywise_test
npm run db:instalar -- postgresql://dev_user:dev_password@localhost:5432/flywise_test
export FLYWISE_TEST_DATABASE_URL=postgresql://dev_user:dev_password@localhost:5432/flywise_test
npm run test:e2e
```

Las suites de catálogo usan un catálogo sintético versionado en `test/fixtures/catalogo/` (países y aeropuertos con forma OurAirports, aerolíneas y rutas con forma OpenFlights); no requieren descargar datos reales.

## 8. Despliegue en Railway (HTTPS)

Railway termina TLS en su borde y publica cada servicio con un dominio HTTPS, lo que cubre RNF-03. El proyecto se despliega como cinco servicios en un mismo proyecto de Railway:

| Servicio | Origen | Configuración |
| --- | --- | --- |
| `postgres` | Plantilla **PostGIS** de Railway | — |
| `redis` | Plantilla **Redis** de Railway | — |
| `api` | Este repositorio, directorio raíz `backend/` | `backend/railway.json` (healthcheck `/api/salud`) |
| `worker` | Este repositorio, directorio raíz `backend/` | Ruta de config `backend/railway.worker.json`, `FLYWISE_ROL=worker` |
| `web` | Este repositorio, directorio raíz `frontend/` | `frontend/railway.json`; dominio público |

La API y el worker usan la misma imagen (`backend/Dockerfile`); `FLYWISE_ROL` elige el proceso. Solo `web` necesita dominio público: el navegador habla con Nuxt, que reenvía `/api/**` a la API por la red privada.

Variables (en `api` y `worker`, con referencias de Railway a los otros servicios):

```bash
NODE_ENV=production
FLYWISE_ROL=api                  # worker en el servicio worker
DATABASE_URL=${{postgres.DATABASE_URL}}
REDIS_HOST=${{redis.RAILWAY_PRIVATE_DOMAIN}}
REDIS_PORT=${{redis.REDISPORT}}
REDIS_USERNAME=default
REDIS_PASSWORD=${{redis.REDISPASSWORD}}
JWT_SECRET=<al menos 32 caracteres aleatorios>
CORS_ORIGIN=https://${{web.RAILWAY_PUBLIC_DOMAIN}}
TRUST_PROXY=1                    # solo api: IP real del cliente para el límite de intentos
PORT=3001                        # solo api
```

En `web`: `FLYWISE_API_URL=http://${{api.RAILWAY_PRIVATE_DOMAIN}}:3001`. Se lee al construir la imagen (la regla de proxy se fija en el build), así que un cambio requiere redeploy.

Primera puesta en marcha, con la base vacía:

1. Desplegar `postgres` y `redis`, luego `api` y `worker`. La API falla el healthcheck hasta que exista el esquema.
2. Instalar el esquema desde la shell del servicio `api` (`railway ssh --service api`): `npm run db:instalar`.
3. Crear el primer administrador en la misma shell: `npm run db:admin -- --correo <correo>`.
4. Reiniciar `worker`, que siembra los servicios de ingesta y sus schedulers, y desplegar `web`.
5. Desde `/admin/servicios`, ejecutar los catálogos (OurAirports países y aeropuertos, OpenFlights aerolíneas y rutas) y luego BTS.

Vuelta atrás: Railway conserva los despliegues anteriores de cada servicio y permite reactivarlos desde su historial. Los cambios de esquema siguen el procedimiento de la sección 7.2.

Para probar las imágenes localmente: `docker build -t flywise-api backend/` y `docker build --build-arg FLYWISE_API_URL=http://127.0.0.1:3001 -t flywise-web frontend/`.

## 9. Despliegue en Azure (VM única, HTTPS)

Una VM Ubuntu 24.04 `Standard_B2ats_v2` (1 GB) con los puertos 22, 80 y 443 abiertos y un nombre DNS configurado ejecuta `deploy/docker-compose.prod.yml`: PostGIS, Redis, API con worker en un proceso (`FLYWISE_ROL=todo`), Nuxt y Caddy, que gestiona el certificado. Las imágenes las construye GitHub Actions (`.github/workflows/imagenes.yml`) y se publican en `ghcr.io`.

Primera puesta en marcha:

```bash
# En la máquina local
scp -i <clave.pem> -r deploy azureuser@<dominio>:

# En la VM
bash deploy/preparar-vm.sh          # y volver a entrar por SSH
cd deploy
cp .env.example .env && nano .env   # dominio y secretos
docker login ghcr.io -u <usuario>   # solo si los paquetes son privados (token con read:packages)
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d postgres redis
docker compose -f docker-compose.prod.yml run --rm api npm run db:instalar
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml exec api npm run db:admin -- --correo <correo>
```

Después, desde `/admin/servicios`, ejecutar los catálogos y luego BTS.

Actualizar: `docker compose -f docker-compose.prod.yml pull && docker compose -f docker-compose.prod.yml up -d`. La vuelta atrás consiste en reconstruir las imágenes desde el commit anterior y repetirlo.
