export interface MedicionPuntualidad {
  granularidad: string;
  desde: string;
  hasta: string;
  /** Proporción 0-1 de llegadas puntuales. */
  llegada: number;
  /** Pertenece a la instantánea publicada hoy. */
  vigente: boolean;
}

export interface ActividadAeropuerto {
  periodo: string;
  despegues: number;
  aterrizajes: number;
  destinos: { codigo: string; nombre: string | null; despegues: number }[];
}

export abstract class LecturaIndicadoresAeropuerto {
  abstract existe(aeropuertoId: string): Promise<boolean>;
  /** Mediciones semanales y acumuladas de todas las instantáneas conservadas. */
  abstract puntualidad(aeropuertoId: string): Promise<MedicionPuntualidad[]>;
  /** Actividad del último mes publicado, o `null` si el aeropuerto no figura. */
  abstract actividad(aeropuertoId: string): Promise<ActividadAeropuerto | null>;
}

const MINIMO_TENDENCIA = 2;
const porcentaje = (ratio: number) => Math.round(ratio * 1000) / 10;

/** Un punto por fecha de cierre semanal; una sola fecha no forma tendencia. */
function tendenciaDe(semanales: MedicionPuntualidad[]) {
  const porFecha = new Map<string, number>();
  // La vigente va al final para que gane si otra instantánea repite la fecha.
  for (const medicion of [...semanales].sort(
    (a, b) => Number(a.vigente) - Number(b.vigente),
  ))
    porFecha.set(medicion.hasta, porcentaje(medicion.llegada));
  if (porFecha.size < MINIMO_TENDENCIA) return [];
  return [...porFecha]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([hasta, valor]) => ({ hasta, valor }));
}

export function resumirPuntualidad(mediciones: MedicionPuntualidad[]) {
  const semanales = mediciones.filter((m) => m.granularidad === 'WK');
  const ultima = (filas: MedicionPuntualidad[]) =>
    filas
      .filter((m) => m.vigente)
      .sort((a, b) => b.hasta.localeCompare(a.hasta))[0];
  const semana = ultima(semanales);
  const anual = ultima(mediciones.filter((m) => m.granularidad === 'Y2D'));
  const referencia = semana ?? anual;
  if (!referencia) return null;
  return {
    semanal: semana ? porcentaje(semana.llegada) : null,
    acumuladoAnual: anual ? porcentaje(anual.llegada) : null,
    desde: referencia.desde,
    hasta: referencia.hasta,
    tendencia: tendenciaDe(semanales),
    atribucion: 'EUROCONTROL',
  };
}

export async function consultarIndicadoresAeropuerto(
  lectura: LecturaIndicadoresAeropuerto,
  aeropuertoId: string,
) {
  const [mediciones, actividad] = await Promise.all([
    lectura.puntualidad(aeropuertoId),
    lectura.actividad(aeropuertoId),
  ]);
  return {
    puntualidad: resumirPuntualidad(mediciones),
    actividad: actividad && { ...actividad, atribucion: 'ANAC — CC BY 4.0' },
  };
}
