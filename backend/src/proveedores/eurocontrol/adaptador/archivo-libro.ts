import { ErrorIngesta } from '../../../ingesta/aplicacion/causa-fallo.js';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { text } from 'node:stream/consumers';
import { pipeline } from 'node:stream/promises';
import { openPromise, type Entry } from 'yauzl';
import ZipStream from 'zip-stream';

const MAX_SOURCE = 32 * 1024 * 1024;
const MAX_EXPANSION = 128 * 1024 * 1024;
const workbookParts = [
  'xl/workbook.xml',
  'xl/_rels/workbook.xml.rels',
  'xl/sharedStrings.xml',
  'xl/styles.xml',
];

function notice(xml: string) {
  const entities: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
  };
  return Array.from(
    xml.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g),
    ([, value]) =>
      value.replace(
        /&(amp|lt|gt|quot|apos);/g,
        (_, entity: string) => entities[entity],
      ),
  ).join('\n');
}

const MAX_ENTRADAS = 500;
const MAX_SHARED_STRINGS = 4 * 1024 * 1024;
const MAX_AVISO = 1024 * 1024;

type Zip = Awaited<ReturnType<typeof openPromise>>;

/** Indexa las entradas del directorio central y rechaza expansiones o duplicados excesivos. */
async function indexarEntradas(zip: Zip) {
  const entries = new Map<string, Entry>();
  let expansion = 0;
  for await (const entry of zip.eachEntry()) {
    const { fileName, uncompressedSize } = entry;
    expansion += uncompressedSize;
    const excedeLimites =
      entries.size >= MAX_ENTRADAS ||
      expansion > MAX_EXPANSION ||
      (fileName === 'xl/sharedStrings.xml' &&
        uncompressedSize > MAX_SHARED_STRINGS);
    if (excedeLimites || entry.isEncrypted() || entries.has(fileName))
      throw new ErrorIngesta(
        'FORMATO_INVALIDO',
        'Límite de descompresión XLSX o entrada duplicada',
      );
    entries.set(fileName, entry);
  }
  return entries;
}

/** Textos de aviso de los dibujos de la hoja (xl/drawings/drawingN.xml). */
async function leerAvisos(zip: Zip, entries: Map<string, Entry>) {
  const notices: string[] = [];
  for (const entry of entries.values()) {
    if (!/^xl\/drawings\/drawing\d+\.xml$/.test(entry.fileName)) continue;
    if (entry.uncompressedSize > MAX_AVISO)
      throw new ErrorIngesta('FORMATO_INVALIDO', 'Aviso XLSX demasiado grande');
    const value = notice(await text(await zip.openReadStreamPromise(entry)));
    if (value) notices.push(value);
  }
  return notices;
}

/** Agrega una entrada al archivo verificado, abortando si la escritura ya falló. */
async function agregarEntrada(
  zip: Zip,
  { archive, writing }: { archive: ZipStream; writing: Promise<void> },
  entry: Entry,
  name: string,
) {
  const stream = await zip.openReadStreamPromise(entry);
  try {
    const appended = new Promise<void>((resolve, reject) => {
      stream.once('error', reject);
      archive.entry(stream, { name }, (error) =>
        error ? reject(error) : resolve(),
      );
    });
    await Promise.race([appended, writing]);
  } finally {
    stream.destroy();
  }
}

/** Copia solo las partes que ExcelJS necesita a un ZIP nuevo, generado desde el directorio central. */
async function escribirVerificado(
  zip: Zip,
  entries: Map<string, Entry>,
  verifiedPath: string,
) {
  const archive = new ZipStream();
  const writing = pipeline(
    archive,
    createWriteStream(verifiedPath, { flags: 'wx' }),
  );
  void writing.catch(() => {});
  try {
    const worksheets = [...entries.keys()].filter((name) =>
      /^xl\/worksheets\/sheet\d+\.xml$/.test(name),
    );
    for (const name of [...workbookParts, ...worksheets]) {
      const entry = entries.get(name);
      if (entry) await agregarEntrada(zip, { archive, writing }, entry, name);
    }
    archive.finalize();
    await writing;
  } catch (error) {
    archive.destroy();
    await writing.catch(() => {});
    throw error;
  }
}

// ExcelJS reads local ZIP records. Give it only entries verified through the central directory.
export async function withWorkbookArchive<T>(
  path: string,
  read: (verifiedPath: string, notices: string[]) => Promise<T>,
): Promise<T> {
  if ((await stat(path)).size > MAX_SOURCE)
    throw new ErrorIngesta('FORMATO_INVALIDO', 'XLSX supera 32 MiB');
  const directory = await mkdtemp(join(tmpdir(), 'flywise-xlsx-'));
  try {
    const verifiedPath = join(directory, 'verificado.xlsx');
    const zip = await openPromise(path, {
      lazyEntries: true,
      autoClose: false,
      strictFileNames: true,
      validateEntrySizes: true,
    });
    let notices: string[];
    try {
      const entries = await indexarEntradas(zip);
      notices = await leerAvisos(zip, entries);
      await escribirVerificado(zip, entries, verifiedPath);
    } finally {
      zip.close();
    }
    return await read(verifiedPath, notices);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
