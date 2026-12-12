import type { EjecucionEtl, EstadoEjecucion, ProveedorOperaciones } from '~/shared/types/ejecucion';
import type { Periodo } from '~/shared/types/periodo';
/** `espera`: hay una carga abierta, pero el proveedor pidió esperar por su cuota y no avanza. */
export type PipelineStatus = 'idle' | 'running' | 'espera' | 'pausado' | 'error' | 'success' | 'advertencia';

export type PipelineId = string;

/** URL HTTPS leída por el servidor o archivo que el administrador sube a mano. */
export type IngestionSourceType = 'http_stream' | 'archivo';
export type IngestionDataFormat = 'csv';
export type TargetEntity = 'paises' | 'aeropuertos' | 'aerolineas' | 'rutas' | 'otp_metrics';

export interface FieldMappingRule {
  columnaOrigen: string;
  campoDestino: string;
  transform?: 'none' | 'uppercase' | 'trim' | 'to_number' | 'to_boolean';
  required?: boolean;
}

export interface TargetFieldDef {
  key: string;
  label: string;
  descripcion: string;
  required: boolean;
  type: string;
}

export const TARGET_FIELDS_CATALOG: Record<TargetEntity, TargetFieldDef[]> = {
paises: [
{ key: "nombre", label: "Nombre", descripcion: "Nombre del país.", required: true, type: "string" },
{ key: "codigoIso", label: "ISO", descripcion: "Código ISO opcional.", required: false, type: "string" }
],
aeropuertos: [
{ key: "idOpenflights", label: "ID OpenFlights", descripcion: "Identificador externo, no UUID interno.", required: true, type: "number" },
{ key: "nombre", label: "Nombre", descripcion: "Nombre original del catálogo.", required: true, type: "string" },
{ key: "ciudad", label: "ciudad", descripcion: "Opcional salvo coordenadas.", required: false, type: "string" },
{ key: "nombrePais", label: "nombrePais", descripcion: "Opcional salvo coordenadas.", required: false, type: "string" },
{ key: "iata", label: "iata", descripcion: "Opcional salvo coordenadas.", required: false, type: "string" },
{ key: "icao", label: "icao", descripcion: "Opcional salvo coordenadas.", required: false, type: "string" },
{ key: "latitud", label: "latitud", descripcion: "Opcional salvo coordenadas.", required: true, type: "number" },
{ key: "longitud", label: "longitud", descripcion: "Opcional salvo coordenadas.", required: true, type: "number" },
{ key: "fuente", label: "fuente", descripcion: "Opcional salvo coordenadas.", required: false, type: "string" }
],
aerolineas: [
{ key: "idOpenflights", label: "ID OpenFlights", descripcion: "Identificador externo, no UUID interno.", required: true, type: "number" },
{ key: "nombre", label: "Nombre", descripcion: "Nombre original del catálogo.", required: true, type: "string" },
{ key: "iata", label: "iata", descripcion: "Dato opcional del catálogo.", required: false, type: "string" },
{ key: "icao", label: "icao", descripcion: "Dato opcional del catálogo.", required: false, type: "string" },
{ key: "pais", label: "pais", descripcion: "Dato opcional del catálogo.", required: false, type: "string" },
{ key: "activa", label: "activa", descripcion: "Dato opcional del catálogo.", required: false, type: "boolean" }
],
rutas: [
{ key: "idOpenflightsOrigen", label: "idOpenflightsOrigen", descripcion: "ID OpenFlights o código externo; no UUID.", required: false, type: "number" },
{ key: "codigoOrigen", label: "codigoOrigen", descripcion: "ID OpenFlights o código externo; no UUID.", required: false, type: "string" },
{ key: "idOpenflightsDestino", label: "idOpenflightsDestino", descripcion: "ID OpenFlights o código externo; no UUID.", required: false, type: "number" },
{ key: "codigoDestino", label: "codigoDestino", descripcion: "ID OpenFlights o código externo; no UUID.", required: false, type: "string" },
{ key: "idOpenflightsAerolinea", label: "idOpenflightsAerolinea", descripcion: "ID OpenFlights o código externo; no UUID.", required: false, type: "number" },
{ key: "codigoAerolinea", label: "codigoAerolinea", descripcion: "ID OpenFlights o código externo; no UUID.", required: false, type: "string" },
{ key: "codigoCompartido", label: "codigoCompartido", descripcion: "ID OpenFlights o código externo; no UUID.", required: false, type: "boolean" },
{ key: "escalas", label: "escalas", descripcion: "ID OpenFlights o código externo; no UUID.", required: false, type: "number" }
],
otp_metrics: [

],
};

export interface PipelineHeader {
  key: string;
  referenciaCredencial: string;
}

export interface PipelineConnectionConfig {
  proveedor?: 'openflights' | 'ourairports';
  tipoFuente: IngestionSourceType;
  /** Solo HTTP. */
  urlEndpoint?: string;
  /** Solo HTTP. */
  metodoHttp?: 'GET';
  headers?: PipelineHeader[];
  formatoDatos: IngestionDataFormat;
  separadorCsv?: string;
  csvConCabecera?: boolean;
}

export interface PipelineScheduleConfig {
  expresionCron: string;
  zonaHoraria?: string;
  tamanoLote: number; // Forzado a 1.000 - 5.000 filas por RNF-04
  tiempoLimiteSegundos: number;
  maximoReintentos: number;
}

export interface ProbeEndpointResult {
  success: boolean;
  statusCode: number;
  latencyMs: number;
  contentType: string;
  sampleRows: Record<string, unknown>[];
  detectedColumns: string[];
  mensajeError?: string;
  estimatedTotalSize?: string;
}

export interface ServicioOperaciones {
  proveedor: ProveedorOperaciones;
  origenId?: string;
  destinoId?: string;
  tramos?: { origenId: string; destinoId: string }[];
}

export interface ProcesoEtl {
  operacion?: ServicioOperaciones;
  intento?: number;
  id: PipelineId;
  /** Identificador legible y estable de la URL (`/admin/fuentes/<slug>`); lo asigna el backend. */
  slug: string;
  latestJobId?: string;
  estadoEjecucion?: EstadoEjecucion;
  pausado?: boolean;
  nombre: string;
  /** Proveedor del servicio (OurAirports, OpenFlights, OAG, BTS…); lo deriva el backend. */
  proveedor?: string;
  descripcion: string;
  icon: string;
  estado: PipelineStatus;
  /** Avance real en %; null si el total de filas aún no se conoce. */
  progressPercent: number | null;
  filasProcesadas: number;
  totalEstimatedRows: number;
  filasDescartadas: number;
  filasExcluidas?: number;
  lastSyncAt: string | null;
  /** Momento y filas aprovechadas de la última ejecución, tenga el resultado que tenga. */
  lastRunAt?: string | null;
  filasCargadas?: number;
  nextScheduledSync: string;
  /** Próxima ejecución del cron en ISO 8601, para ordenar. */
  proximaEjecucion?: string | null;
  /** Hasta cuándo el proveedor pidió esperar por su cuota (ISO 8601); null o ausente si no hay espera. */
  esperaCuotaHasta?: string | null;
  scheduleDescription: string;
  averageSpeedRowsPerSec: number;
  currentStepMessage?: string;
  // Propiedades añadidas para configuración extensible y personalizada
  esSistema?: boolean;
  entidadDestino?: TargetEntity;
  conexion?: PipelineConnectionConfig;
  mapeoEsquema?: FieldMappingRule[];
  configuracionProgramacion?: PipelineScheduleConfig;
}

export interface EtlGlobalMetrics {
  /** `loading` hasta la primera respuesta: no se afirma «Al día» sin haber consultado. */
  systemHealth: 'loading' | 'optimal' | 'syncing' | 'attention_needed';
  lastGlobalSync: string;
}

export interface PoblacionOperacion {
  origenId: string;
  destinoId: string;
  aerolineaId: string;
}

export interface TriggerSyncOptions {
  /** Mes a cargar en un servicio de operaciones. */
  periodo?: Periodo;
  procesoId: PipelineId;
  autorizarCambioFuente?: PoblacionOperacion[];
  /** Solo servicios de tipo archivo: el CSV que se sube y se ejecuta. */
  archivo?: File;
}



/** Ejecución del historial ETL, con la duración que calcula el backend. */
export type EjecucionHistorial = EjecucionEtl & {
  durationMs: number | null;
  /** Completada, pero descartó más del 25 % de las filas. */
  conAdvertencias?: boolean;
  /** Filas cargadas sobre las analizadas (sin las excluidas); null sin filas analizadas. */
  tasaExitoPercent?: number | null;
};
/** Campos editables de un proceso de catálogo (`PATCH /etl/procesos/:id`). */
export type CambiosProceso = Partial<Pick<StoredPipeline, 'nombre' | 'descripcion' | 'entidadDestino' | 'conexion' | 'mapeoEsquema' | 'configuracionProgramacion' | 'pausado'>>;
export type StoredPipeline = Pick<ProcesoEtl, 'id' | 'slug' | 'operacion' | 'nombre' | 'proveedor' | 'descripcion' | 'entidadDestino' | 'esSistema' | 'conexion' | 'mapeoEsquema' | 'configuracionProgramacion'> & {
  pausado: boolean;
  /** Próxima ejecución real del cron (ISO 8601); null si no está programado. */
  proximaEjecucion?: string | null;
  esperaCuotaHasta?: string | null;
};
