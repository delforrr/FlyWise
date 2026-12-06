/**
 * Calentamiento de la caché (restricción del SRS): tras invalidar, se precalculan las
 * lecturas públicas más pedidas para que el primer lector no pague la consulta.
 * `infraestructura` no conoce a los dueños de las lecturas: estos registran sus
 * lecturas calentables en `RegistroCalentadores` (Strategy) y el job las recorre.
 */
import { Injectable } from '@nestjs/common';

// Los valores son nombres persistidos en Redis: cambiarlos deja trabajos huérfanos.
export const COLA_CALENTAMIENTO = 'calentamiento-cache';
export const TRABAJO_CALENTAR_CACHE = 'calentar-cache';

export interface LecturaCalentable {
  /** Identifica la lectura en el registro y en los logs. */
  nombre: string;
  /**
   * Ejecuta la lectura por el camino cacheado, de modo que el resultado quede
   * guardado con la generación vigente. Devuelve las filas del resultado.
   * Debe ser idempotente: si ya está caliente, solo lee.
   */
  calentar(): Promise<{ filas: number }>;
}

@Injectable()
export class RegistroCalentadores {
  private readonly lecturas = new Map<string, LecturaCalentable>();

  /** Registrar de nuevo el mismo nombre reemplaza la lectura (reinicios de módulos). */
  registrar(...lecturas: LecturaCalentable[]) {
    for (const lectura of lecturas) this.lecturas.set(lectura.nombre, lectura);
  }

  todas(): LecturaCalentable[] {
    return [...this.lecturas.values()];
  }
}
