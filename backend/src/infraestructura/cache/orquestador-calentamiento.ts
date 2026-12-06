import { Injectable, Logger } from '@nestjs/common';
import { RegistroCalentadores } from './calentamiento-cache.js';

export interface ResumenCalentamiento {
  lecturas: number;
  claves: number;
  filas: number;
  errores: number;
  duracionMs: number;
}

/** Recorre las lecturas registradas y registra claves, filas y duración. */
@Injectable()
export class OrquestadorCalentamiento {
  private readonly logger = new Logger(OrquestadorCalentamiento.name);

  constructor(private readonly registro: RegistroCalentadores) {}

  /**
   * Una lectura que falla no impide calentar las demás; si alguna falló se lanza al
   * final para que BullMQ reintente (las ya calientes solo se releen).
   */
  async calentar(): Promise<ResumenCalentamiento> {
    const inicio = Date.now();
    const lecturas = this.registro.todas();
    let claves = 0;
    let filas = 0;
    const fallidas: string[] = [];
    for (const lectura of lecturas) {
      try {
        filas += (await lectura.calentar()).filas;
        claves++;
      } catch (error) {
        fallidas.push(lectura.nombre);
        this.logger.warn(
          `No se pudo calentar ${lectura.nombre}: ${error instanceof Error ? error.message : 'error'}`,
        );
      }
    }
    const resumen = {
      lecturas: lecturas.length,
      claves,
      filas,
      errores: fallidas.length,
      duracionMs: Date.now() - inicio,
    };
    this.logger.log(
      `Caché calentada: ${claves}/${lecturas.length} claves, ${filas} filas, ${resumen.duracionMs} ms`,
    );
    if (fallidas.length)
      throw new Error(`Falló el calentamiento de: ${fallidas.join(', ')}`);
    return resumen;
  }
}
