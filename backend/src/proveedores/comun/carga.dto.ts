import type { CausaFallo } from '../../ingesta/aplicacion/causa-fallo.js';
import type { EstadoEjecucion } from '../../ingesta/aplicacion/ciclo-ejecucion.js';
import { tasaExito } from '../../ingesta/aplicacion/descartes.js';
import { progresoEjecucion } from '../../ingesta/aplicacion/progreso-ejecucion.js';
import { timestampToJson } from '../../infraestructura/postgres/timestamp.js';

/** Una carga de cualquier fuente, tal como la muestra la administración. */
export interface CargaDto {
  id: string;
  estado: EstadoEjecucion;
  periodo: string | null;
  /** Qué se pidió cuando el período no alcanza: producto o tramos. */
  alcance: string | null;
  intento: number;
  filasProcesadas: number;
  filasDescartadas: number;
  /** Porcentaje de filas analizadas que se cargaron (RF-06.1); null sin filas analizadas. */
  tasaExitoPercent: number | null;
  progresoPercent: number | null;
  causa: CausaFallo | null;
  mensajeError: string | null;
  iniciadoEn: string | null;
  finalizadoEn: string | null;
  reintentable: boolean;
  /** Sus datos son los publicados hoy. */
  vigente: boolean;
}

interface EjecucionLeida {
  id: string;
  estado: EstadoEjecucion;
  periodo: string | null;
  intento: number;
  filasTotales: number;
  filasProcesadas: number;
  filasDescartadas: number;
  /** Descartadas a propósito (fuera de alcance): no cuentan como error. */
  filasExcluidas: number;
  resultado?: unknown;
  mensajeError: string | null;
  iniciadoEn: string | null;
  finalizadoEn: string | null;
}

interface DetalleCarga {
  alcance?: string | null;
  /** Estados desde los que la fuente admite volver a pedir la carga. */
  reintentaDesde: readonly EstadoEjecucion[];
  vigentes: ReadonlySet<string>;
}

function causaGuardada({ estado, resultado }: EjecucionLeida) {
  if (estado !== 'failed') return null;
  const causa = (resultado as { causa?: CausaFallo } | null)?.causa;
  return causa ?? 'INTERNO';
}

const fecha = (valor: string | null) =>
  valor === null ? null : timestampToJson(valor);

export function aCargaDto(
  ejecucion: EjecucionLeida,
  { alcance = null, reintentaDesde, vigentes }: DetalleCarga,
): CargaDto {
  const { id, estado, periodo, intento, mensajeError } = ejecucion;
  return {
    id,
    estado,
    periodo,
    alcance,
    intento,
    filasProcesadas: ejecucion.filasProcesadas,
    filasDescartadas: ejecucion.filasDescartadas,
    tasaExitoPercent: tasaExito(
      ejecucion.filasProcesadas,
      ejecucion.filasDescartadas - ejecucion.filasExcluidas,
    ),
    progresoPercent: progresoEjecucion(ejecucion),
    causa: causaGuardada(ejecucion),
    mensajeError,
    iniciadoEn: fecha(ejecucion.iniciadoEn),
    finalizadoEn: fecha(ejecucion.finalizadoEn),
    reintentable: reintentaDesde.includes(estado),
    vigente: vigentes.has(id),
  };
}
