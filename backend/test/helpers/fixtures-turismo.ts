import { readFileSync } from 'node:fs';

/** Respuesta real recortada de una fuente del módulo turístico (test/fixtures/turismo). */
export function fixtureTurismo(nombre: string): unknown {
  return JSON.parse(
    readFileSync(
      new URL(`../fixtures/turismo/${nombre}.json`, import.meta.url),
      'utf8',
    ),
  ) as unknown;
}
