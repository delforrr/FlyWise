import { extremosDistintos } from '../../catalogo/dominio/ruta.js';
import { esFechaIso } from './fechas.js';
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
/** Operación observada; su proveedor es el del servicio de la ejecución que la carga. */
export type ObservacionVuelo = Operacion & { idRegistroFuente: string };

type DatosOperacion = Omit<Operacion, 'demoraLlegadaMinutos'> & {
  demoraLlegadaMinutos?: number | null;
};

const ESTADOS_VALIDOS = ['ARRIVED', 'CANCELLED', 'DIVERTED', 'UNKNOWN'];

/** Reglas de la operación, en el orden en que se informan; la primera que falla es el motivo. */
function motivoInvalido(datos: DatosOperacion) {
  if (!extremosDistintos(datos.origenId, datos.destinoId))
    return 'Origen y destino deben ser distintos';
  if (!datos.numeroVuelo.trim()) return 'El número de vuelo es obligatorio';
  if (!esFechaIso(datos.fechaVuelo) || datos.fechaVuelo < '0001-01-01')
    return 'Fecha de vuelo inválida';
  if (datos.fechaVuelo > new Date().toISOString().slice(0, 10))
    return 'Sólo se admiten operaciones finalizadas';
  if (!ESTADOS_VALIDOS.includes(datos.estado))
    return 'Resultado de la operación inválido';
  if (!demoraCoherente(datos))
    return 'La demora debe ser entera cuando está disponible y nula para estados distintos de ARRIVED';
  return null;
}

function demoraCoherente(datos: DatosOperacion) {
  const { demoraLlegadaMinutos: demora } = datos;
  if (demora == null) return true;
  return datos.estado === 'ARRIVED' && Number.isInteger(demora);
}

export function validarOperacion(datos: DatosOperacion): Operacion {
  const motivo = motivoInvalido(datos);
  if (motivo) throw new RangeError(motivo);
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
