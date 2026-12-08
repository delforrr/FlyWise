import {
  ErrorIngesta,
  type CausaFallo,
} from '../../../ingesta/aplicacion/causa-fallo.js';
import type {
  HorariosOperacion,
  ObservacionVuelo,
} from '../../../operaciones/dominio/operacion.js';
import type { EvidenciaOperacion } from '../../../ingesta/aplicacion/adaptador-operaciones.js';

export type Codigos = { iata?: string; icao?: string };
export type ConsultaOag = {
  periodo: string;
  origenCodigo: string;
  destinoCodigo: string;
  tipoCodigo: 'IATA' | 'ICAO';
};
export type LecturaOag = {
  consulta: ConsultaOag;
  cursores: string[];
  filasPrevias?: number;
  totalEsperado?: number;
  paginasEsperadas?: number;
  limitePagina?: number;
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
  checkpoint?: CheckpointOag;
};
export type ProgresoOag = {
  total: number;
  descartadas: number;
  paginas: number;
  /** Filas descartadas por aerolínea que el catálogo no reconoce. */
  sinReconocer?: Record<string, number>;
};
export type CheckpointOag = {
  cursores: string[];
  totalEsperado?: number;
  paginasEsperadas?: number;
  limitePagina?: number;
  total: number;
  descartadas: number;
  candidatos: [string, VueloResuelto][];
};
export type TramoLeido = {
  alcance: TramoOag;
  observaciones: ObservacionVuelo[];
};
export type AvanceOag = {
  preparados: TramoLeido[];
  progreso: ProgresoOag;
  pagina?: CheckpointOag;
};

export function alcanceDe(snapshot: unknown) {
  return (snapshot as { conexion?: AlcanceOag } | null)?.conexion;
}
