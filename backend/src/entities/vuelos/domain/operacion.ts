import { extremosDistintos } from '../../rutas/domain/ruta.js';
export type HorariosOperacion = {
  salidaProgramadaUtc: string | null;
  salidaRealUtc: string | null;
  llegadaProgramadaUtc: string | null;
  llegadaRealUtc: string | null;
  desfaseOrigenMinutos: number | null;
  evidenciaFecha: 'desfase-origen' | 'fecha-informada';
};

export interface Operacion {
  fechaVuelo: string;
  horarios?: HorariosOperacion | null;
  numeroVuelo: string;
  origenId: string;
  destinoId: string;
  aerolineaId: string;
  estado: 'ARRIVED' | 'CANCELLED' | 'DIVERTED' | 'UNKNOWN';
  demoraLlegadaMinutos: number | null;
}
export type ObservacionVuelo = Operacion & {
  fuente: string;
  idRegistroFuente: string;
};

export function validarOperacion(
  datos: Omit<Operacion, 'demoraLlegadaMinutos'> & {
    demoraLlegadaMinutos?: number | null;
  },
): Operacion {
  if (!extremosDistintos(datos.origenId, datos.destinoId))
    throw new RangeError('Origen y destino deben ser distintos');
  if (!datos.numeroVuelo.trim())
    throw new RangeError('El número de vuelo es obligatorio');
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(datos.fechaVuelo) ||
    datos.fechaVuelo < '0001-01-01' ||
    !Number.isFinite(Date.parse(datos.fechaVuelo)) ||
    new Date(datos.fechaVuelo).toISOString().slice(0, 10) !== datos.fechaVuelo
  )
    throw new RangeError('Fecha de vuelo inválida');
  if (datos.fechaVuelo > new Date().toISOString().slice(0, 10))
    throw new RangeError('Sólo se admiten operaciones finalizadas');
  if (!['ARRIVED', 'CANCELLED', 'DIVERTED', 'UNKNOWN'].includes(datos.estado))
    throw new RangeError('Resultado de la operación inválido');
  if (
    datos.estado === 'ARRIVED'
      ? datos.demoraLlegadaMinutos != null &&
        !Number.isInteger(datos.demoraLlegadaMinutos)
      : datos.demoraLlegadaMinutos != null
  )
    throw new RangeError(
      'La demora debe ser entera cuando está disponible y nula para estados distintos de ARRIVED',
    );
  return {
    fechaVuelo: datos.fechaVuelo,
    horarios: datos.horarios ?? null,
    numeroVuelo: datos.numeroVuelo,
    origenId: datos.origenId,
    destinoId: datos.destinoId,
    aerolineaId: datos.aerolineaId,
    estado: datos.estado,
    demoraLlegadaMinutos: datos.demoraLlegadaMinutos ?? null,
  };
}

export function mismaOperacionProgramada(
  anterior: Omit<Operacion, 'horarios'>,
  siguiente: Operacion,
) {
  return (
    anterior.fechaVuelo === siguiente.fechaVuelo &&
    anterior.origenId === siguiente.origenId &&
    anterior.destinoId === siguiente.destinoId &&
    anterior.aerolineaId === siguiente.aerolineaId &&
    anterior.numeroVuelo === siguiente.numeroVuelo
  );
}
