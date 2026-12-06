import type { Codigos, ProgresoOag, TramoLeido } from './alcance-oag.js';

export interface RepositorioCargaOag {
  resolverAerolinea(codigos: Codigos): Promise<string | null>;
  // Confirma las observaciones y el estado 'ready' en la misma transacción.
  guardar(
    id: string,
    intento: number,
    tramos: TramoLeido[],
    progreso: ProgresoOag,
  ): Promise<void>;
}
