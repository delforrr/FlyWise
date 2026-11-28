type LecturaCsv = {
  formatoDatos: 'csv';
  separadorCsv?: string;
  csvConCabecera?: boolean;
};

// Persist references, never literal credentials from the UI's conexion form.
export type ConexionHttp = LecturaCsv & {
  proveedor?: 'openflights' | 'ourairports';
  tipoFuente: 'http_stream';
  urlEndpoint: string;
  metodoHttp: 'GET';
  headers?: { key: string; referenciaCredencial: string }[];
};

/** Archivo subido a mano. El servicio no lo tiene; la ejecución guarda cuál se cargó. */
export type ConexionArchivo = LecturaCsv & {
  tipoFuente: 'archivo';
  archivoId?: string;
  nombreArchivo?: string;
};

export type PipelineConnectionConfig = ConexionHttp | ConexionArchivo;

/** Proveedor instalado de una conexión HTTP; un archivo subido no tiene proveedor. */
export const proveedorDe = (conexion: PipelineConnectionConfig) =>
  conexion.tipoFuente === 'http_stream' ? conexion.proveedor : undefined;

/** Cabeceras con referencias de credencial; solo las conexiones HTTP las tienen. */
export const cabecerasDe = (conexion: PipelineConnectionConfig) =>
  conexion.tipoFuente === 'http_stream' ? (conexion.headers ?? []) : [];

/** Lo que se registra como origen de una ejecución, sin rutas internas del servidor. */
export const uriFuenteDe = (conexion: PipelineConnectionConfig) =>
  conexion.tipoFuente === 'http_stream'
    ? conexion.urlEndpoint
    : `archivo:${conexion.nombreArchivo ?? 'sin nombre'}`;

export type FieldMappingRule = {
  columnaOrigen: string;
  campoDestino: string;
  transform?: 'none' | 'uppercase' | 'trim' | 'to_number' | 'to_boolean';
  required?: boolean;
};

export type PipelineScheduleConfig = {
  expresionCron: string;
  zonaHoraria?: string;
  tamanoLote: number;
  tiempoLimiteSegundos: number;
  maximoReintentos: number;
};

export type PipelineConfiguration = {
  conexion: PipelineConnectionConfig;
  mapeoEsquema: FieldMappingRule[];
  configuracionProgramacion: PipelineScheduleConfig;
};

export const MAX_DISCARDED_SAMPLES_PER_JOB = 100;
