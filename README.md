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

### Codificación Semántica de Rutas

La representación visual de los arcos de vuelo refleja el desempeño histórico del tramo:

- Verde (Puntualidad Alta): OTP-15 superior al 85%.
- Amarillo (Puntualidad Moderada): OTP-15 entre el 60% y el 85%.
- Rojo (Puntualidad Deficiente / Alta Demora): OTP-15 inferior al 60%.

### Modelo Analítico y Clave de Agregación

El [contrato de Prisma](backend/prisma/contract.prisma) describe entidades y restricciones; el [diagrama de dominio](docs/diagrams/02-dominio.mermaid) muestra su estructura. La documentación interactiva de la API está disponible en `/api/docs`.

Las cuentas ADMIN pueden administrar aeropuertos, aerolíneas y rutas desde `/admin/aeropuertos`, `/admin/aerolineas` y `/admin/rutas`. Las operaciones y sus métricas son de solo lectura: los metadatos de edición manual se retiraron en T14. Para actualizar una base existente, seguir las [notas de recuperación de T07](docs/tickets/T07.md#actualización-y-recuperación); el detalle de la composición de lecturas está en [T15](docs/tickets/T15.md).

Las consultas analíticas de rendimiento operan sobre la tupla:

```text
(Aeropuerto Origen, Aeropuerto Destino, Aerolínea Operadora, Periodo Temporal)
```

### Fuentes de Datos Abiertas

- **OurAirports:** Catálogo geoespacial de aeropuertos, códigos IATA e ICAO, coordenadas geográficas bajo estándar WGS 84 (SRID 4326), elevación y país.
- **OpenFlights:** Mapeo de rutas globales, pares de conexión y aerolíneas activas.
- **BTS TranStats** (Bureau of Transportation Statistics) **y ANAC:** Registros operativos de vuelos, causas de demoras y métricas de cancelación.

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
        BTS["BTS / ANAC (Telemetría)"]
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
    Stream --> Batch
    Batch --> Workers
    Workers -->|"Inserción Transaccional"| DB
    Workers -->|"Precálculo de Rutas Frecuentes"| Cache
```

- **Supervisión de Pipelines:** Monitoreo del estado de sincronización de cada fuente de datos configurada (OurAirports, OpenFlights, BTS TranStats, ANAC).
- **Registro de Auditoría en Tiempo Real:** Consola de eventos con métricas de lotes procesados, tiempos de ejecución y registro de excepciones.
- **Gestión de Descarte de Registros:** Inspección de muestras de datos inconsistentes descartadas durante la ingestión y herramientas de reintento selectivo.
- **Controles de Flujo:** Disparo manual de sincronizaciones, pausa de colas y reintento de tareas fallidas.

### 4.4 Acceso administrativo y sesiones recordadas

Todas las rutas `/admin/**` requieren una sesión, incluida la navegación directa y SSR. “Recordar sesión” mantiene el acceso durante un máximo de 7 días, sin marcarlo, la sesión tiene un máximo de 24 horas. El botón “Salir” revoca la sesión en el backend.

## 5. Estructura del Repositorio

```text
.
├── backend/                   # API REST y servicios de dominio en NestJS
│   ├── prisma/
│   │   └── contract.prisma    # Contrato Prisma 8 de PostgreSQL y PostGIS
│   ├── src/
│   │   ├── entities/          # Invariantes de dominio (catálogo, rutas, vuelos); sin ORM ni Nest
│   │   ├── metrics/           # Política OTP, publicación y contexto de ruta (puerto LecturaContextoRuta)
│   │   ├── ingestion/         # Casos de uso de ingesta (application), programación y OAG (infrastructure, oag)
│   │   ├── adapters/          # Lectura y traducción de fuentes: OAG, BTS, ANAC, EUROCONTROL, OpenFlights, OurAirports
│   │   ├── infrastructure/    # PostgreSQL (postgres/), Redis (redis/) y caché de lecturas (cache/)
│   │   ├── common/            # Pipe de validación, filtro e interceptor globales
│   │   ├── actividad/ bts/ indicadores/ etl/   # Módulos de servicio por fuente (coordinación + infrastructure/)
│   │   ├── airports/ airlines/ countries/ routes/ vuelos/  # Consultas y administración de catálogos y operaciones
│   │   ├── auth/ users/       # Autenticación JWT y usuarios
│   │   ├── app.module.ts
│   │   └── main.ts
│   ├── package.json
│   └── tsconfig.json
├── frontend/                  # Aplicación web en Nuxt 4
│   ├── app/
│   │   ├── assets/            # Hojas de estilo y tokens de diseño Tailwind v4
│   │   ├── features/          # Un directorio por feature: components/, composables/, services/, utils/
│   │   │   ├── autenticacion/ # Sesión y formulario de acceso administrativo
│   │   │   ├── mapa-vuelos/   # Canvas WebGL (MapLibre + Deck.gl), HUD y atajos
│   │   │   ├── rutas/         # Búsqueda, selección y paneles de rutas y puntualidad
│   │   │   ├── etl/           # Servicios ETL, asistente y supervisión de colas
│   │   │   ├── usuarios/      # Administración de usuarios
│   │   │   └── …              # actividad, bts, catalogos, indicadores, paises, vuelos
│   │   ├── layouts/           # Plantillas de diseño (hero-split, admin)
│   │   ├── pages/             # Rutas de la aplicación (/, /explorar, /admin, /login)
│   │   ├── shared/            # Componentes reutilizables, modales y utilidades
│   │   ├── types/             # Definiciones de tipos TypeScript de dominio
│   │   └── app.vue
│   ├── nuxt.config.ts
│   └── package.json
├── docker-compose.yml         # Configuración de contenedores PostgreSQL (PostGIS) y Redis
├── AGENTS.md                  # Guardrails técnicos, gobernanza Git y Quality Gate
├── GEMINI.md                  # Contexto arquitectónico del sistema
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

1. Crear el archivo de variables de entorno `.env` en la raíz de `backend/`:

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
entre peticiones de la misma suscripción. Por defecto vale 0. La pausa compartida
por `Retry-After` ante un HTTP 429 se aplica también con intervalo 0.

1. Exportar `DATABASE_URL` en la terminal (sin `?schema=public` para compatibilidad con `psql`) y crear el esquema inicial:

```bash
npx prisma contract emit
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/functions.sql
npx prisma db init --db "$DATABASE_URL"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/constraints.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/changes/20261115_bloqueos_transaccionales.sql
npx prisma db verify --db "$DATABASE_URL"
```

Las funciones y triggers propios se trasladaron al backend; ver la [arquitectura por contratos](docs/specs/02-arquitectura-por-contratos.md).

El contrato de Prisma crea las tablas BTS en instalaciones nuevas. En bases anteriores que ya ejecutaron `20261108_bts.sql`, adoptar esas tablas emitiendo el contrato nuevo, verificando el esquema y firmando la base con `prisma db sign --no-advance-ref`. `constraints.sql` instala la restricción de ofertas y las configuraciones iniciales de ANAC y EUROCONTROL. Para una base existente con el modelo en español, consultar el [orden de actualización y recuperación del catálogo](docs/tickets/T07.md#actualización-y-recuperación).

Para actualizar una base existente a los bloqueos por fila, detener todas las instancias que escriben (API y workers). Emitir el contrato nuevo, aplicar `20261115_bloqueos_transaccionales.sql`, verificar con `prisma db verify --schema-only`, firmar con `prisma db sign --no-advance-ref` y verificar el contrato completo antes de iniciar la versión nueva. Para volver a la versión anterior, detener primero la nueva, emitir el contrato anterior, firmar y verificar antes de reanudar el servicio. La tabla adicional se puede conservar.

Para actualizar una instalación con el esquema anterior de ANAC, consultar primero el [procedimiento de T08](docs/tickets/T08.md#actualización-y-recuperación). Para retirar los CHECK de negocio y la vista de conteo, seguir la [actualización y recuperación de T09](docs/tickets/T09.md#actualización-y-recuperación).

Prisma 8 está fijado a las versiones RC del lockfile. Se parte del contrato actual, sin historial de migraciones. El arranque requiere `psql`.

Consultar también la [integración de OAG](docs/specs/04-implementacion-oag-transicion.md) y el [cierre de T12](docs/tickets/T12.md).

El ETL importa países, aeropuertos, aerolíneas y rutas por HTTPS desde los procesos configurados de OpenFlights y OurAirports, con streams y upsert. El constructor y el monitoreo consultan la API real. La puntualidad OTP-15 se publica a partir de las métricas mensuales de OAG y BTS; sin métrica publicada el mapa muestra "Sin datos". No se cargan datos de muestra ni se crea un administrador automáticamente.

Si actualizás desde una versión que ofrecía cargas locales, detené los workers anteriores antes de arrancar la nueva versión. Las cargas locales pendientes se cierran y quedan en el historial. Ejecutá el proceso configurado para volver a cargar el catálogo.

1. Iniciar el servidor de desarrollo:

```bash
npm run start:dev
```

La API estará disponible en `http://localhost:3001/api`.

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

Para cargar OpenFlights desde el panel de servicios, ejecutá los procesos configurados en orden: países, aeropuertos, aerolíneas y rutas. Para OurAirports, ejecutá primero países y luego aeropuertos. Las cuentas existentes se conservan. En una instalación nueva, registrá una cuenta y asignale el rol `ADMIN` mediante una operación administrativa controlada en PostgreSQL antes de acceder a la administración.


### Pruebas E2E con el catálogo de OpenFlights

Las suites de catálogo, identidad de importación y reintentos usan una versión fija de los cuatro archivos de OpenFlights. Desde la raíz del repositorio, extraelos a un directorio temporal:

```bash
export OPENFLIGHTS_FIXTURE_DIR="$(mktemp -d)"
git archive c7868fb9dc476916410c520daa05ce01db3b4b8f backend/data |
  tar -x -C "$OPENFLIGHTS_FIXTURE_DIR" --strip-components=2
```

Para las pruebas que consultan un catálogo ya importado, cargá los archivos en una base de pruebas aislada en este orden: países, aeropuertos, aerolíneas y rutas. Usá el mismo directorio de fixtures al ejecutar las suites.
