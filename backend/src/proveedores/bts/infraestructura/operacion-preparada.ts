import type { ObservacionVuelo } from '../../../operaciones/dominio/operacion.js';
import { fechaInformadaBts } from '../adaptador/operacion-bts.js';

const ESTADOS = ['ARRIVED', 'CANCELLED', 'DIVERTED'] as const;
const invalido = () => new Error('Registro BTS preparado inválido');

function texto(registro: Record<string, unknown>, campo: string) {
  const valor = registro[campo];
  if (typeof valor !== 'string') throw invalido();
  return valor;
}

function estadoDe(valor: unknown) {
  const estado = ESTADOS.find((e) => e === valor);
  if (!estado) throw invalido();
  return estado;
}

function demoraDe(valor: unknown) {
  if (valor !== null && typeof valor !== 'number') throw invalido();
  return valor;
}

/** Valida una operación guardada en la tabla de preparación y la convierte en observación de vuelo. */
export function operacionPreparada(identidad: string, observacion: unknown) {
  if (!observacion || typeof observacion !== 'object') throw invalido();
  const registro = observacion as Record<string, unknown>;
  return {
    fechaVuelo: texto(registro, 'fechaVuelo'),
    numeroVuelo: texto(registro, 'numeroVuelo'),
    origenId: texto(registro, 'origenId'),
    destinoId: texto(registro, 'destinoId'),
    aerolineaId: texto(registro, 'aerolineaId'),
    estado: estadoDe(registro.estado),
    demoraLlegadaMinutos: demoraDe(registro.demoraLlegadaMinutos),
    horarios: fechaInformadaBts,
    idRegistroFuente: identidad,
  } satisfies ObservacionVuelo;
}
