export interface ActividadRuta {
  /** Mes publicado del que salen las cifras (puede no ser el pedido). */
  periodo: string;
  despegues: number;
  promedioDiario: number;
  operadores: { nombre: string; despegues: number }[];
}

export interface PuntualidadAeropuerto {
  aeropuerto: string;
  desde: string;
  hasta: string;
  puntualidadLlegada: number;
  nombre: string;
  puntualidadSalida: number | null;
  /** Promedio diario de llegadas del período. */
  llegadasPorDia: number | null;
  /** Porcentaje de la programación que efectivamente operó. */
  programacionOperada: number | null;
}

/**
 * Lectura de contexto de una ruta con fuentes externas ya publicadas.
 * Las implementaciones deciden qué proveedor y formato respaldan cada dato.
 * Sin mes, o si ese mes no está publicado, usan lo último publicado.
 */
export abstract class LecturaContextoRuta {
  /** Despegues del tramo, o `null` si no hay actividad publicada. */
  abstract actividadMensual(
    origenId: string,
    destinoId: string,
    mes?: string,
  ): Promise<ActividadRuta | null>;
  /** Puntualidad de llegada (0-100) más reciente de cada aeropuerto. */
  abstract puntualidadAeropuertos(
    aeropuertoIds: string[],
    mes?: string,
  ): Promise<PuntualidadAeropuerto[]>;
}

export async function consultarContextoRuta(
  lectura: LecturaContextoRuta,
  consulta: { origenId: string; destinoId: string; periodo?: string },
) {
  const ids = [consulta.origenId, consulta.destinoId];
  const mes = consulta.periodo && consulta.periodo + '-01';
  const [actividad, delMes] = await Promise.all([
    lectura.actividadMensual(consulta.origenId, consulta.destinoId, mes),
    lectura.puntualidadAeropuertos(ids, mes),
  ]);
  const indicadores =
    mes && !delMes.length ? await lectura.puntualidadAeropuertos(ids) : delMes;
  return { actividad: actividad?.despegues ? actividad : null, indicadores };
}
