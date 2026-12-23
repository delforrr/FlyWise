import {
  ErrorIngesta,
  type CausaFallo,
} from '../../../ingesta/aplicacion/causa-fallo.js';
import type {
  HorariosOperacion,
  ObservacionVuelo,
} from '../../../operaciones/dominio/operacion.js';
import type { EvidenciaOperacion } from '../../../ingesta/aplicacion/adaptador-operaciones.js';
import type {
  CoberturaTramo,
  EstadoCobertura,
} from '../../../operaciones/dominio/cobertura.js';

export type Codigos = { iata?: string; icao?: string };
export type ConsultaOag = {
  periodo: string;
  origenCodigo: string;
  destinoCodigo: string;
  tipoCodigo: 'IATA' | 'ICAO';
  /** Con fechas se lee una muestra (una página por fecha, `muestra-oag.ts`); sin ellas, el mes entero. */
  fechas?: string[];
};
export type LecturaOag = {
  consulta: ConsultaOag;
  cursores: string[];
  filasPrevias?: number;
  totalEsperado?: number;
  paginasEsperadas?: number;
  limitePagina?: number;
  /** Aviso de que se repitió una página porque OAG pidió esperar. */
  alRepetirPagina?: () => void;
};
export type CursorOag = {
  valor: string;
  totalEsperado?: number;
  paginasEsperadas?: number;
  limitePagina: number;
};
export type OperacionOag = EvidenciaOperacion & {
  id: string;
  carrier: Codigos;
  fechaVuelo: string;
  numeroVuelo: string;
  horarios: HorariosOperacion;
  revision: number;
};

export type VueloResuelto = Omit<OperacionOag, 'carrier'> & {
  aerolineaId: string;
};

export class FalloOag extends ErrorIngesta {
  constructor(
    mensaje: string,
    {
      causa = 'FORMATO_INVALIDO',
      ...opciones
    }: { causa?: CausaFallo; cause?: unknown } = {},
  ) {
    super(causa, mensaje, opciones);
  }
}

export type ParametrosTramoOag = {
  origenId: string;
  destinoId: string;
  periodo: string;
};
export type TramoOag = ParametrosTramoOag &
  ConsultaOag & {
    autorizarCambioFuente?: string[];
  };
export type AlcanceOag = TramoOag & {
  otrosTramos?: TramoOag[];
  /** Ejecución cuyo avance se retoma. */
  reanudaDe?: string;
  /** Lote de la carga mensual: hasta cuándo (epoch ms) se leen tramos en esta tanda. */
  campania?: { hasta: number };
};
export type ProgresoOag = {
  total: number;
  descartadas: number;
  paginas: number;
  /** Filas descartadas por aerolínea que el catálogo no reconoce. */
  sinReconocer?: Record<string, number>;
  /** Páginas repetidas porque OAG pidió esperar (HTTP 429). */
  repeticiones?: number;
  /** Lo leído por la ejecución que se reanuda: no cuenta para los topes de esta. */
  heredado?: { filas: number; paginas: number };
};
/** Filas recibidas y descartadas de un tramo por código de aerolínea (`IATA/ICAO`). */
export type AerolineasTramoOag = Record<
  string,
  { filas: number; descartadas: number }
>;
export type CheckpointOag = {
  cursores: string[];
  totalEsperado?: number;
  paginasEsperadas?: number;
  limitePagina?: number;
  total: number;
  descartadas: number;
  candidatos: [string, VueloResuelto][];
  aerolineas?: AerolineasTramoOag;
};
/** Cómo va o cómo terminó la lectura de un tramo. */
export type EstadoTramoOag =
  | EstadoCobertura
  | 'pendiente'
  | 'leyendo'
  /** Un fallo impidió terminarlo: no se publica y reintentar lo completa. */
  | 'interrumpido';
// Alias y no interfaz: se guarda como JSON en el resultado de la ejecución.
export type InformeTramoOag = Omit<CoberturaTramo, 'estado'> & {
  estado: EstadoTramoOag;
  origenCodigo: string;
  destinoCodigo: string;
  paginas: number;
  paginasEsperadas: number | null;
  descartadas: number;
  aerolineas: AerolineasTramoOag;
};
export type TramoLeido = {
  alcance: TramoOag;
  observaciones: ObservacionVuelo[];
  informe: InformeTramoOag;
};
export type AvanceOag = {
  /** Solo los tramos completos: el resto se vuelve a leer. */
  preparados: TramoLeido[];
  progreso: ProgresoOag;
  /** Última página guardada del tramo que quedó a medias, identificado por `tramoPagina`. */
  pagina?: CheckpointOag;
  tramoPagina?: string;
};

export const claveTramoOag = (tramo: { origenId: string; destinoId: string }) =>
  `${tramo.origenId}|${tramo.destinoId}`;

export function alcanceDe(snapshot: unknown) {
  return (snapshot as { conexion?: AlcanceOag } | null)?.conexion;
}
