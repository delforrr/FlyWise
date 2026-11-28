import {
  validarOperacion,
  type ObservacionVuelo,
} from '../../../entities/vuelos/domain/operacion.js';
import type { OperacionOag } from './alcance-oag.js';

export type VueloResuelto = Omit<OperacionOag, 'carrier'> & {
  aerolineaId: string;
};

export function prepararPublicacionOag(
  candidatos: Iterable<VueloResuelto>,
  alcance: { origenId: string; destinoId: string },
) {
  const observaciones: ObservacionVuelo[] = [];
  for (const vuelo of candidatos) {
    observaciones.push({
      fuente: 'OAG',
      idRegistroFuente: JSON.stringify([vuelo.aerolineaId, vuelo.id]),
      ...validarOperacion({
        origenId: alcance.origenId,
        destinoId: alcance.destinoId,
        aerolineaId: vuelo.aerolineaId,
        fechaVuelo: vuelo.fechaVuelo,
        horarios: vuelo.horarios,
        numeroVuelo: vuelo.numeroVuelo,
        estado: vuelo.estado ?? 'UNKNOWN',
        demoraLlegadaMinutos: vuelo.demoraLlegadaMinutos,
      }),
    });
  }
  return observaciones;
}
