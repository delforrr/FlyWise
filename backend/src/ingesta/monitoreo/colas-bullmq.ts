import type { Queue } from 'bullmq';
import {
  ESTADOS_TRABAJO,
  type ConteosCola,
  type ConteosTrabajos,
  type LecturaColas,
} from './lectura-colas.js';

/** Adaptador de `LecturaColas` sobre las colas de BullMQ registradas en el módulo. */
export class ColasBullmq implements LecturaColas {
  constructor(private readonly colas: readonly Queue[]) {}

  conteos(): Promise<ConteosCola[]> {
    return Promise.all(
      this.colas.map(async (cola) => {
        const [crudos, pausada] = await Promise.all([
          cola.getJobCounts(...ESTADOS_TRABAJO),
          cola.isPaused(),
        ]);
        const trabajos = Object.fromEntries(
          ESTADOS_TRABAJO.map((estado) => [estado, crudos[estado] ?? 0]),
        ) as ConteosTrabajos;
        return { nombre: cola.name, pausada, trabajos };
      }),
    );
  }

  async proximasEjecuciones(cola: string) {
    const queue = this.colas.find(({ name }) => name === cola);
    const planificadores = (await queue?.getJobSchedulers(0, -1)) ?? [];
    const proximas = new Map<string, Date>();
    for (const { key, next } of planificadores)
      if (next) proximas.set(key, new Date(next));
    return proximas;
  }
}
