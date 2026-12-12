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
type ConexionArchivo = LecturaCsv & {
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

type FieldMappingRule = {
  columnaOrigen: string;
  campoDestino: string;
  transform?: 'none' | 'uppercase' | 'trim' | 'to_number' | 'to_boolean';
  required?: boolean;
};

type PipelineScheduleConfig = {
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

export type Proveedor =
  | 'OpenFlights'
  | 'OurAirports'
  | 'OAG'
  | 'BTS'
  | 'ANAC'
  | 'EUROCONTROL'
  | 'ANAC_BRASIL'
  | 'Personalizado';

/** Lo que la tabla `servicios` guarda de una configuración: cron y zona en columnas, el resto en `configuracion`. */
export type FilaServicio = {
  proveedor: Proveedor;
  expresionCron: string;
  zonaHoraria: string;
  configuracion: unknown;
};

type ConfiguracionGuardada = {
  conexion?: Record<string, unknown>;
  mapeoEsquema?: FieldMappingRule[];
  tamanoLote?: number;
  tiempoLimiteSegundos?: number;
  maximoReintentos?: number;
};

// La API conserva `conexion.proveedor`; la base lo guarda una sola vez, en su columna.
const PROVEEDOR_EN_CONEXION: Partial<Record<Proveedor, string>> = {
  OurAirports: 'ourairports',
  OAG: 'OAG',
  BTS: 'BTS',
  ANAC_BRASIL: 'ANAC_BRASIL',
};

export function proveedorDeConexion(
  conexion: { proveedor?: string } | undefined,
  porDefecto: Proveedor = 'Personalizado',
): Proveedor {
  switch (conexion?.proveedor) {
    case 'ourairports':
      return 'OurAirports';
    case 'openflights':
      return 'OpenFlights';
    case 'OAG':
    case 'BTS':
    case 'ANAC_BRASIL':
      return conexion.proveedor;
    default:
      return porDefecto;
  }
}

/** Reconstruye la configuración que consumen workers, DTO y API a partir de la fila. */
export function configuracionDe(fila: FilaServicio): PipelineConfiguration {
  const guardada = (fila.configuracion ?? {}) as ConfiguracionGuardada;
  const proveedor = PROVEEDOR_EN_CONEXION[fila.proveedor];
  return {
    conexion: {
      ...guardada.conexion,
      ...(proveedor && { proveedor }),
    } as PipelineConnectionConfig,
    mapeoEsquema: guardada.mapeoEsquema ?? [],
    configuracionProgramacion: {
      expresionCron: fila.expresionCron,
      zonaHoraria: fila.zonaHoraria,
      tamanoLote: guardada.tamanoLote ?? 2000,
      tiempoLimiteSegundos: guardada.tiempoLimiteSegundos ?? 300,
      maximoReintentos: guardada.maximoReintentos ?? 2,
    },
  };
}

/** Alcance de un servicio de operaciones (OAG o BTS): mes y tramos configurados. */
export type AlcanceOperaciones = {
  periodo: string;
  origenId?: string;
  destinoId?: string;
  tramos?: { origenId: string; destinoId: string }[];
};

const texto = (valor: unknown) =>
  typeof valor === 'string' ? valor : undefined;

function tramosDe(valor: unknown): AlcanceOperaciones['tramos'] {
  if (!Array.isArray(valor)) return undefined;
  return valor.flatMap((item: unknown) => {
    const { origenId, destinoId } = (item ?? {}) as Record<string, unknown>;
    return typeof origenId === 'string' && typeof destinoId === 'string'
      ? [{ origenId, destinoId }]
      : [];
  });
}

/**
 * Lee el alcance de la conexión guardada como JSON. La base no garantiza la
 * forma de la columna, así que cada campo se estrecha en vez de asumirse.
 */
export function alcanceOperaciones(conexion: object): AlcanceOperaciones {
  const guardada = conexion as Record<string, unknown>;
  return {
    periodo: texto(guardada.periodo) ?? '',
    origenId: texto(guardada.origenId),
    destinoId: texto(guardada.destinoId),
    tramos: tramosDe(guardada.tramos),
  };
}

/** Inversa de `configuracionDe`: separa columnas y JSON, sin duplicar el proveedor. */
export function filaDe(config: {
  conexion: object;
  mapeoEsquema?: object[];
  configuracionProgramacion: Partial<PipelineScheduleConfig>;
}) {
  const conexion: Record<string, unknown> = { ...config.conexion };
  delete conexion.proveedor;
  const {
    expresionCron = '',
    zonaHoraria = 'UTC',
    ...limites
  } = config.configuracionProgramacion;
  // Sale de DTO validados u objetos literales: es JSON plano.
  const configuracion = {
    conexion,
    mapeoEsquema: config.mapeoEsquema ?? [],
    ...limites,
  } as unknown as { [clave: string]: Json };
  return { expresionCron, zonaHoraria, configuracion };
}

type Json =
  | string
  | number
  | boolean
  | null
  | readonly Json[]
  | { readonly [clave: string]: Json };

/** Fila de `servicios` tal como la expone la API: configuración reconstruida, sin columnas internas. */
export function vistaServicio<T extends FilaServicio>(fila: T) {
  const datos: Partial<T> = { ...fila };
  delete datos.configuracion;
  delete datos.expresionCron;
  delete datos.zonaHoraria;
  return {
    ...(datos as Omit<T, 'configuracion' | 'expresionCron' | 'zonaHoraria'>),
    ...configuracionDe(fila),
  };
}
