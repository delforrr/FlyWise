import {
  demoraPromedioMin,
  elegiblesOtp,
  porcentajeOtp,
  tasaCancelacion,
} from './otp.js';

/** Contadores publicados de un mes para una aerolínea del par. */
export interface MesPublicado {
  periodo: string;
  aerolinea: string;
  vuelosTotales: number;
  vuelosCancelados: number;
  vuelosPuntuales: number;
  vuelosSinEvidencia: number;
  vuelosSinEstado: number;
  vuelosDesviados: number;
  demoraLlegadaTotalMinutos: number;
}

/** Un punto de la serie: null cuando el mes no tiene métrica publicada. */
export interface PuntoTendencia {
  periodo: string;
  vuelos: number;
  otp15: number | null;
  tasaCancelacion: number | null;
  demoraPromedioMin: number | null;
}

export interface SerieTendencia {
  /** IATA de la aerolínea, o null para la serie del par (todas las aerolíneas juntas). */
  aerolinea: string | null;
  puntos: PuntoTendencia[];
}

type Contadores = Omit<MesPublicado, 'periodo' | 'aerolinea'>;

const VACIO: Contadores = {
  vuelosTotales: 0,
  vuelosCancelados: 0,
  vuelosPuntuales: 0,
  vuelosSinEvidencia: 0,
  vuelosSinEstado: 0,
  vuelosDesviados: 0,
  demoraLlegadaTotalMinutos: 0,
};

function sumar(a: Contadores, b: Contadores): Contadores {
  return {
    vuelosTotales: a.vuelosTotales + b.vuelosTotales,
    vuelosCancelados: a.vuelosCancelados + b.vuelosCancelados,
    vuelosPuntuales: a.vuelosPuntuales + b.vuelosPuntuales,
    vuelosSinEvidencia: a.vuelosSinEvidencia + b.vuelosSinEvidencia,
    vuelosSinEstado: a.vuelosSinEstado + b.vuelosSinEstado,
    vuelosDesviados: a.vuelosDesviados + b.vuelosDesviados,
    demoraLlegadaTotalMinutos:
      a.demoraLlegadaTotalMinutos + b.demoraLlegadaTotalMinutos,
  };
}

function punto(periodo: string, c: Contadores | undefined): PuntoTendencia {
  if (!c || c.vuelosTotales === 0)
    return {
      periodo,
      vuelos: 0,
      otp15: null,
      tasaCancelacion: null,
      demoraPromedioMin: null,
    };
  const elegibles = elegiblesOtp(
    c.vuelosTotales,
    c.vuelosCancelados,
    c.vuelosSinEvidencia,
  );
  return {
    periodo,
    vuelos: c.vuelosTotales,
    otp15: porcentajeOtp(c.vuelosPuntuales, elegibles),
    tasaCancelacion: tasaCancelacion(
      c.vuelosTotales,
      c.vuelosCancelados,
      c.vuelosSinEstado,
    ),
    demoraPromedioMin: demoraPromedioMin(
      c.demoraLlegadaTotalMinutos,
      elegibles,
      c.vuelosDesviados,
    ),
  };
}

/**
 * Series mensuales de un par: una por aerolínea y una del par completo, que suma los
 * contadores (pondera por vuelos, no promedia porcentajes). Los meses van en orden
 * cronológico y sin huecos: un mes sin métrica queda con valores null.
 */
export function seriesTendencia(
  periodos: string[],
  meses: MesPublicado[],
): SerieTendencia[] {
  const cronologicos = [...periodos].sort();
  const porAerolinea = new Map<string, Map<string, Contadores>>();
  const delPar = new Map<string, Contadores>();
  for (const { periodo, aerolinea, ...contadores } of meses) {
    const serie = porAerolinea.get(aerolinea) ?? new Map<string, Contadores>();
    serie.set(periodo, contadores);
    porAerolinea.set(aerolinea, serie);
    delPar.set(periodo, sumar(delPar.get(periodo) ?? VACIO, contadores));
  }
  const serie = (aerolinea: string | null, datos: Map<string, Contadores>) => ({
    aerolinea,
    puntos: cronologicos.map((periodo) => punto(periodo, datos.get(periodo))),
  });
  return [
    serie(null, delPar),
    ...[...porAerolinea.keys()]
      .sort()
      .map((aerolinea) => serie(aerolinea, porAerolinea.get(aerolinea)!)),
  ];
}
