import { soloHosts } from '../../comun/adaptador/politica-fuentes.js';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Transform, Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { crc32 } from 'node:zlib';
import yauzl, { type Entry, type ZipFile } from 'yauzl';
import { openCsvSource } from '../../comun/adaptador/fuente-http.js';

const MAX_ZIP = 128 * 1024 * 1024;
const MAX_CSV = 1024 * 1024 * 1024;

export async function descargarBts(url: string) {
  const directory = await mkdtemp(join(tmpdir(), 'flywise-bts-'));
  const path = join(directory, 'mes.zip');
  try {
    const source = await openCsvSource(
      {
        tipoFuente: 'http_stream',
        metodoHttp: 'GET',
        formatoDatos: 'csv',
        urlEndpoint: url,
      },
      soloHosts('www.transtats.bts.gov'),
      600,
    );
    let bytes = 0;
    await pipeline(
      source,
      new Transform({
        transform(chunk: Buffer, _encoding, done) {
          bytes += chunk.length;
          done(
            bytes > MAX_ZIP ? new Error('ZIP BTS supera 128 MiB') : null,
            chunk,
          );
        },
      }),
      createWriteStream(path),
    );
    return {
      path,
      cleanup: () => rm(directory, { recursive: true, force: true }),
    };
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}

function abrirZip(path: string) {
  return new Promise<ZipFile>((resolve, reject) =>
    yauzl.open(
      path,
      { lazyEntries: true, autoClose: false, validateEntrySizes: true },
      (error, file) => (error ? reject(error) : resolve(file)),
    ),
  );
}

const MAX_ENTRADAS_ZIP = 16;

function entradaPeligrosa(entry: Entry, entradas: number, bytes: number) {
  return (
    entradas > MAX_ENTRADAS_ZIP ||
    bytes > MAX_CSV ||
    Boolean(entry.generalPurposeBitFlag & 1) ||
    /(^\/|\.\.|\\)/.test(entry.fileName)
  );
}

/** Recorre el ZIP sin descomprimir: exige límites razonables y exactamente un CSV. */
function buscarEntradaCsv(zip: ZipFile) {
  return new Promise<Entry>((resolve, reject) => {
    let entradas = 0;
    let bytes = 0;
    const csvEntries: Entry[] = [];
    zip.on('error', reject);
    zip.on('entry', (entry: Entry) => {
      entradas++;
      bytes += entry.uncompressedSize;
      if (entradaPeligrosa(entry, entradas, bytes)) {
        reject(new Error('ZIP BTS inválido o excede límites de descompresión'));
        return;
      }
      if (/\.csv$/i.test(entry.fileName)) csvEntries.push(entry);
      zip.readEntry();
    });
    zip.on('end', () =>
      csvEntries.length === 1
        ? resolve(csvEntries[0])
        : reject(new Error('BTS debe contener exactamente un CSV')),
    );
    zip.readEntry();
  });
}

/** Expone el CSV de la entrada con tope de bytes y verificación del CRC al terminar. */
async function leerEntradaCsv(zip: ZipFile, entry: Entry) {
  const input = await new Promise<Readable>((resolve, reject) =>
    zip.openReadStream(entry, (error, stream) =>
      error ? reject(error) : resolve(stream),
    ),
  );
  // El consumidor inicia el flujo después de registrar el intento en la base.
  let fallo: Error | undefined;
  input.on('error', (error) => {
    fallo = error;
  });
  zip.on('error', (error: Error) => input.destroy(error));
  const stream = Readable.from(
    (async function* () {
      let bytes = 0;
      let checksum = 0;
      if (fallo) throw fallo;
      for await (const chunk of input as AsyncIterable<Buffer>) {
        bytes += chunk.length;
        if (bytes > MAX_CSV) throw new Error('CSV BTS supera 1 GiB');
        checksum = crc32(chunk, checksum);
        yield chunk;
      }
      if (checksum !== entry.crc32)
        throw new Error('El CRC del CSV BTS no coincide');
    })(),
    { objectMode: false },
  );
  return {
    stream,
    bytes: entry.uncompressedSize,
    close: () => {
      input.destroy();
      stream.destroy();
      zip.close();
    },
  };
}

export async function abrirCsvBts(
  path: string,
): Promise<{ stream: Readable; bytes: number; close: () => void }> {
  if ((await stat(path)).size > MAX_ZIP)
    throw new Error('ZIP BTS supera 128 MiB');
  const zip = await abrirZip(path);
  try {
    return await leerEntradaCsv(zip, await buscarEntradaCsv(zip));
  } catch (error) {
    zip.close();
    throw error;
  }
}
