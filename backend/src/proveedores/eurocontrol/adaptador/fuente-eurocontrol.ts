import { soloHosts } from '../../comun/adaptador/politica-fuentes.js';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { openCsvSource } from '../../comun/adaptador/fuente-http.js';

export const EUROCONTROL_PRODUCTS = ['network', 'stakeholder'] as const;
export type ProductoEurocontrol = (typeof EUROCONTROL_PRODUCTS)[number];

export const EUROCONTROL_URLS: Record<ProductoEurocontrol, string> = {
  network:
    'https://www.eurocontrol.int/Economics/Download/Network_Punctuality.xlsx',
  stakeholder:
    'https://www.eurocontrol.int/Economics/Download/Stakeholder_Punctuality.xlsx',
};

const LIMITE_BYTES = 32 * 1024 * 1024;

/** Descarga el libro a un temporal acotado a 32 MiB; `cleanup` lo elimina. */
export async function descargarLibroEurocontrol(producto: ProductoEurocontrol) {
  const directory = await mkdtemp(join(tmpdir(), 'flywise-eurocontrol-'));
  const path = join(directory, 'source.xlsx');
  try {
    const source = await openCsvSource(
      {
        tipoFuente: 'http_stream',
        urlEndpoint: EUROCONTROL_URLS[producto],
        metodoHttp: 'GET',
        formatoDatos: 'csv',
      },
      soloHosts('www.eurocontrol.int'),
      120,
    );
    let bytes = 0;
    await pipeline(
      source,
      async function* (chunks: AsyncIterable<Buffer>) {
        for await (const chunk of chunks) {
          bytes += chunk.length;
          if (bytes > LIMITE_BYTES)
            throw new Error('EUROCONTROL supera 32 MiB');
          yield chunk;
        }
      },
      createWriteStream(path, { flags: 'wx' }),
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

/** SHA-256 del archivo, leído en streaming. */
export async function checksumArchivo(path: string) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path))
    hash.update(chunk as Buffer);
  return hash.digest('hex');
}
