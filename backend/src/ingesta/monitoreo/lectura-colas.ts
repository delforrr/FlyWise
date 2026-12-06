/** Estados de trabajo que se informan por cola. */
export const ESTADOS_TRABAJO = [
  'waiting',
  'active',
  'completed',
  'failed',
  'delayed',
] as const;

export type ConteosTrabajos = Record<(typeof ESTADOS_TRABAJO)[number], number>;

/** `paused` ya no es un tipo de trabajo en BullMQ: la pausa es un estado de la cola. */
export interface ConteosCola {
  nombre: string;
  pausada: boolean;
  trabajos: ConteosTrabajos;
}

/** Token del puerto de lectura de las colas. */
export const LECTURA_COLAS = Symbol('LECTURA_COLAS');

/**
 * Lectura del estado de las colas (solo lectura, sin asumir en qué proceso corren
 * los workers: se consulta Redis, no el `Worker`).
 */
export interface LecturaColas {
  /** Conteos de trabajos de todas las colas registradas; falla si Redis no responde. */
  conteos(): Promise<ConteosCola[]>;
  /** Próxima ejecución de cada planificador de la cola (clave: id del planificador). */
  proximasEjecuciones(cola: string): Promise<Map<string, Date>>;
}
