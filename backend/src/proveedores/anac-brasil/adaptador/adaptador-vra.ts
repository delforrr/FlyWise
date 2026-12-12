import { pipeline, type Readable } from 'node:stream';
import csv from 'csv-parser';
import type {
  AdaptadorOperaciones,
  FilaOperacion,
} from '../../../ingesta/aplicacion/adaptador-operaciones.js';
import {
  normalizarVra,
  type FilaVra,
  type OperacionVra,
} from './operacion-vra.js';

export type LecturaVra = {
  periodo: string;
  source: Readable | (() => Promise<Readable>);
  registrarBytes(this: void, chunk: Buffer | string): void;
};
export const ADAPTADOR_VRA = Symbol('ADAPTADOR_VRA');
const TAMANO_LOTE = 2000;

/**
 * Lee el CSV mensual del VRA por stream: la primera línea es «Atualizado em: …» (con BOM) y
 * después viene el encabezado entre comillas, separado por punto y coma.
 */
export class AdaptadorVra implements AdaptadorOperaciones<
  LecturaVra,
  OperacionVra
> {
  async *leerLotes({ periodo, source, registrarBytes }: LecturaVra) {
    const input = typeof source === 'function' ? await source() : source;
    const registros = csv({ separator: ';', skipLines: 1, maxRowBytes: 65536 });
    input.on('data', registrarBytes);
    pipeline(input, registros, (error) => {
      if (error) registros.destroy(error);
    });
    let numeroFila = 0;
    let filas: FilaOperacion<OperacionVra>[] = [];
    try {
      for await (const raw of registros) {
        const original = raw as FilaVra;
        const resultado = normalizarVra(original, periodo, ++numeroFila);
        filas.push(
          'causa' in resultado
            ? { tipo: 'descarte', ...resultado, original }
            : { tipo: 'operacion', operacion: resultado },
        );
        if (filas.length === TAMANO_LOTE) {
          yield { filas };
          filas = [];
        }
      }
      if (filas.length) yield { filas };
    } finally {
      registros.destroy();
      input.off('data', registrarBytes);
    }
  }
}
