export interface ActividadRuta {
  despegues: number;
}

export interface PuntualidadAeropuerto {
  aeropuerto: string;
  desde: string;
  hasta: string;
  puntualidadLlegada: number;
}

/**
 * Lectura de contexto de una ruta con fuentes externas ya publicadas.
 * Las implementaciones deciden qué proveedor y formato respaldan cada dato.
 */
export abstract class LecturaContextoRuta {
  /** Despegues publicados del mes en el tramo, o `null` si no hay actividad. */
  abstract actividadMensual(
    origenId: string,
    destinoId: string,
    mes: string,
  ): Promise<ActividadRuta | null>;
  /** Puntualidad de llegada (0-100) más reciente de cada aeropuerto en el mes. */
  abstract puntualidadAeropuertos(
    aeropuertoIds: string[],
    mes: string,
  ): Promise<PuntualidadAeropuerto[]>;
}

export async function consultarContextoRuta(
  lectura: LecturaContextoRuta,
  consulta: { origenId: string; destinoId: string; periodo: string },
) {
  const mes = consulta.periodo + '-01';
  const [actividad, indicadores] = await Promise.all([
    lectura.actividadMensual(consulta.origenId, consulta.destinoId, mes),
    lectura.puntualidadAeropuertos(
      [consulta.origenId, consulta.destinoId],
      mes,
    ),
  ]);
  return { actividad: actividad?.despegues ? actividad : null, indicadores };
}
