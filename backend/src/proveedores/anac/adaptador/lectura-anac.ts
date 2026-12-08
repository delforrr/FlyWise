import { soloHosts } from '../../comun/adaptador/politica-fuentes.js';
import { createHash } from 'node:crypto';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import csv from 'csv-parser';
import { ErrorIngesta } from '../../../ingesta/aplicacion/causa-fallo.js';
import { openCsvSource } from '../../comun/adaptador/fuente-http.js';
import {
  ANAC_HEADERS,
  cabeceraAnac,
  fechaUtcAnac,
  normalizarMovimiento,
  type MovimientoAnac,
} from './anac.js';

export const ANAC_HOST = 'datos.transporte.gob.ar';
const MAX_FICHA_BYTES = 1024 * 1024;
const MAX_CSV_BYTES = 1024 * 1024 * 1024;
const MAX_FILA_BYTES = 65536;
const TAMANO_LOTE_ANAC = 2000;

const conexionHttp = (urlEndpoint: string) => ({
  tipoFuente: 'http_stream' as const,
  urlEndpoint,
  metodoHttp: 'GET' as const,
  formatoDatos: 'csv' as const,
});

/** Resuelve el único CSV de la ficha oficial y lo abre como flujo. */
export async function descargarCsvAnac(fichaUrl: string) {
  const response = await openCsvSource(
    conexionHttp(fichaUrl),
    soloHosts(ANAC_HOST),
    30,
  );
  let body = '';
  for await (const chunk of response) {
    body += String(chunk);
    if (Buffer.byteLength(body) > MAX_FICHA_BYTES) {
      response.destroy();
      throw new Error('Ficha ANAC demasiado grande');
    }
  }
  const resourceId = new URL(fichaUrl).pathname
    .split('/')
    .filter(Boolean)
    .at(-1)!;
  const links = [
    ...body.matchAll(/href=["']([^"']+\.csv(?:[^"']*)?)["']/gi),
  ].map((match) => new URL(match[1].replaceAll('&amp;', '&'), fichaUrl));
  const candidates = [
    ...new Set(
      links
        .filter(
          (url) =>
            url.hostname === ANAC_HOST &&
            url.pathname.includes(`/resource/${resourceId}/download/`) &&
            !url.search &&
            !url.hash,
        )
        .map((url) => url.href),
    ),
  ];
  if (candidates.length !== 1)
    throw new ErrorIngesta(
      'FORMATO_INVALIDO',
      'No se encontró un único CSV en la ficha ANAC',
    );
  const uri = candidates[0];
  return {
    fuente: await openCsvSource(conexionHttp(uri), soloHosts(ANAC_HOST), 600),
    uri,
  };
}

interface FilaAnacDescartada {
  numeroFila: number;
  motivo: string;
  fila: Record<string, string>;
}

interface ManejadoresLecturaAnac {
  /** Recibe lotes de movimientos válidos; la lectura espera su resolución. */
  alLote(lote: MovimientoAnac[]): Promise<void>;
  alDescartar(descartada: FilaAnacDescartada): Promise<void>;
}

/** Transform que cuenta bytes (con tope) y calcula el checksum de lo que pasa. */
function crearLimiteConChecksum() {
  const hash = createHash('sha256');
  let bytes = 0;
  const transform = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      bytes += chunk.length;
      if (bytes > MAX_CSV_BYTES) {
        callback(new Error('ANAC excede el límite de descarga de 1 GiB'));
        return;
      }
      hash.update(chunk);
      callback(null, chunk);
    },
  });
  return { transform, checksum: () => hash.digest('hex') };
}

/** Parser del CSV de ANAC; avisa si la cabecera trae todas las columnas esperadas. */
function crearParserAnac(alCabecera: (validos: boolean) => void) {
  const parser = csv({
    separator: ';',
    strict: true,
    maxRowBytes: MAX_FILA_BYTES,
    mapHeaders: ({ header }) => {
      const nombre = cabeceraAnac(header);
      return ANAC_HEADERS.includes(nombre) ? nombre : null;
    },
  });
  parser.on('headers', (headers: (string | null)[]) => {
    const validos = ANAC_HEADERS.every((header) => headers.includes(header));
    alCabecera(validos);
    if (!validos)
      parser.destroy(
        new ErrorIngesta('FORMATO_INVALIDO', 'Cabecera ANAC incompatible'),
      );
  });
  return parser;
}

/**
 * Lee el CSV en streaming: limita bytes, calcula el checksum y valida cabecera
 * y fechas. Solo emite filas del mes pedido; el resto se ignora sin descartarlo.
 */
export async function leerMovimientosAnac(
  fuente: Readable,
  periodo: string,
  manejadores: ManejadoresLecturaAnac,
) {
  let numeroFila = 0;
  let encabezadosValidos = false;
  const diasObservados = new Set<string>();
  let lote: MovimientoAnac[] = [];
  const vaciar = async () => {
    if (!lote.length) return;
    const pendiente = lote;
    lote = [];
    await manejadores.alLote(pendiente);
  };
  const limite = crearLimiteConChecksum();
  const parser = crearParserAnac((validos) => {
    encabezadosValidos = validos;
  });
  await pipeline(fuente, limite.transform, parser, async (rows) => {
    for await (const input of rows) {
      numeroFila++;
      const fila = input as Record<string, string>;
      const fecha = fechaUtcAnac(fila['Fecha UTC'] ?? '');
      if (fecha && fecha.slice(0, 7) !== periodo) continue;
      try {
        if (!fecha) throw new Error('Fecha UTC inválida');
        lote.push(normalizarMovimiento(fila, numeroFila, fecha));
        diasObservados.add(fecha);
      } catch (error) {
        await manejadores.alDescartar({
          numeroFila,
          motivo:
            error instanceof Error ? error.message : 'Movimiento inválido',
          fila,
        });
      }
      if (lote.length === TAMANO_LOTE_ANAC) await vaciar();
    }
  });
  await vaciar();
  return {
    encabezadosValidos,
    diasObservados: diasObservados.size,
    checksum: limite.checksum(),
  };
}
