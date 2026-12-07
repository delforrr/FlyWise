import { Logger } from '@nestjs/common';
import { describirError, sanitizar } from '../../common/logging/sanitizar.js';
import type { Transaction } from '../../infraestructura/postgres/db.js';
import type {
  FalloIntento,
  InicioIntento,
  RegistroIntentos,
} from '../aplicacion/ciclo-ejecucion.js';
import type {
  Ejecucion,
  EjecucionesRepository,
} from './ejecuciones.repository.js';

function resumen(
  ejecucionId: string,
  duracionMs: number,
  fila: Partial<Ejecucion>,
) {
  const { estado = 'terminada' } = fila;
  const filas = (
    [
      ['procesadas', fila.filasProcesadas],
      ['insertadas', fila.filasInsertadas],
      ['descartadas', fila.filasDescartadas],
      ['excluidas', fila.filasExcluidas],
    ] as const
  )
    .map(([nombre, cantidad]) => `${cantidad ?? 0} ${nombre}`)
    .join(', ');
  return `Ejecución ${ejecucionId}: ${estado} en ${duracionMs} ms; filas: ${filas}`;
}

/** Registra inicio, resultado (con filas y duración) y fallo de cada ejecución. */
export class RegistroConLog implements RegistroIntentos<Transaction> {
  private readonly logger = new Logger('Ejecuciones');

  constructor(private readonly ejecuciones: EjecucionesRepository) {}

  async iniciar(inicio: InicioIntento<Transaction>) {
    const reservado = await this.ejecuciones.iniciar(inicio);
    const id = `Ejecución ${inicio.ejecucionId} intento ${inicio.intento}`;
    if (reservado) this.logger.log(`${id}: iniciada`);
    else this.logger.debug(`${id}: ya tomada por otro proceso`);
    return reservado;
  }

  async terminado(ejecucionId: string, duracionMs: number) {
    try {
      const fila = await this.ejecuciones.buscar(ejecucionId);
      this.logger.log(resumen(ejecucionId, duracionMs, fila ?? {}));
    } catch (error) {
      this.logger.warn(
        `Ejecución ${ejecucionId}: sin resumen (${describirError(error)})`,
      );
    }
  }

  async fallar(fallo: FalloIntento<Transaction>) {
    const resultado = await this.ejecuciones.fallar(fallo);
    const mensaje = `Ejecución ${fallo.ejecucionId} intento ${fallo.intento}: ${sanitizar(fallo.mensaje)}`;
    if (fallo.reintenta) this.logger.warn(`${mensaje}; se reintentará`);
    else this.logger.error(mensaje);
    return resultado;
  }
}
