import { BadRequestException, Injectable } from '@nestjs/common';
import csv from 'csv-parser';
import { Transform } from 'node:stream';
import { pipeline as proceso } from 'node:stream/promises';
import {
  openCsvSource,
  redactSourceRow,
} from '../../proveedores/comun/adaptador/fuente-http.js';
import { PoliticaFuentes } from '../../proveedores/comun/adaptador/politica-fuentes.js';
import type { ConexionHttp } from '../aplicacion/configuracion-proceso.js';
import type { ConexionProcesoDto } from './dto/proceso.dto.js';

const FILAS_MUESTRA = 5;
const BYTES_SONDEO = 1024 * 1024;
const SEGUNDOS_SONDEO = 30;

/** Prueba una conexión HTTP: lee unas pocas filas del CSV y las devuelve sin credenciales. */
@Injectable()
export class SondeoCsv {
  constructor(private readonly politica: PoliticaFuentes) {}

  async probar(dto: ConexionProcesoDto) {
    if (dto.tipoFuente !== 'http_stream')
      throw new BadRequestException('Solo se prueban conexiones por URL');
    const conexion = dto as ConexionHttp;
    const inicio = performance.now();
    const estado = { statusCode: 0, contentType: '' };
    try {
      const sampleRows = await this.leerMuestra(conexion, estado);
      return {
        success: true,
        ...estado,
        latencyMs: Math.round(performance.now() - inicio),
        sampleRows,
        detectedColumns: Object.keys(sampleRows[0] ?? {}),
      };
    } catch (error) {
      return {
        success: false,
        ...estado,
        latencyMs: Math.round(performance.now() - inicio),
        sampleRows: [],
        detectedColumns: [],
        mensajeError:
          error instanceof BadRequestException
            ? error.message
            : 'No fue posible leer una muestra CSV válida de la fuente autorizada',
      };
    }
  }

  private async leerMuestra(
    conexion: ConexionHttp,
    estado: { statusCode: number; contentType: string },
  ) {
    const fuente = await openCsvSource(
      conexion,
      this.politica,
      SEGUNDOS_SONDEO,
    );
    estado.statusCode = fuente.statusCode ?? 0;
    estado.contentType = String(fuente.headers['content-type'] ?? '');
    const sampleRows: Record<string, string>[] = [];
    try {
      await proceso(
        fuente,
        limitarBytes(BYTES_SONDEO),
        csv({
          headers: conexion.csvConCabecera ? undefined : false,
          separator: conexion.separadorCsv ?? ',',
          maxRowBytes: BYTES_SONDEO,
        }),
        async (rows: AsyncIterable<Record<string, string>>) => {
          for await (const row of rows) {
            sampleRows.push(redactSourceRow(row, conexion, this.politica));
            if (sampleRows.length === FILAS_MUESTRA) break;
          }
        },
      );
    } catch (error) {
      // Cortar la lectura al juntar la muestra es esperado; cualquier otro fallo se informa.
      if (sampleRows.length !== FILAS_MUESTRA) throw error;
    }
    return sampleRows;
  }
}

function limitarBytes(maximo: number) {
  let bytes = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      bytes += chunk.length;
      callback(bytes > maximo ? new Error('probe limit') : null, chunk);
    },
  });
}
