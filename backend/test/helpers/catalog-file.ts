import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';

export function catalogFile(path: string) {
  return Readable.from(
    (async function* () {
      yield* createReadStream(path);
    })(),
  );
}
