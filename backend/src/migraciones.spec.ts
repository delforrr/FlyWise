import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const leer = <T>(...ruta: string[]) =>
  JSON.parse(readFileSync(join(...ruta), 'utf8')) as T;

const MIGRACIONES = resolve(process.cwd(), 'prisma/migrations/app');

describe('Migraciones del esquema', () => {
  const pasos = readdirSync(MIGRACIONES, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^\d/.test(e.name))
    .map((e) => e.name)
    .sort()
    .map((nombre) =>
      leer<{ from: string | null; to: string }>(
        MIGRACIONES,
        nombre,
        'migration.json',
      ),
    );

  it('forman una sola cadena desde la base vacía', () => {
    expect(pasos.map((p) => p.from)).toEqual([
      null,
      ...pasos.slice(0, -1).map((p) => p.to),
    ]);
  });

  it('llegan al contrato actual (si falla: npm run db:migracion -- <nombre>)', () => {
    const contrato = leer<{ storage: { storageHash: string } }>(
      process.cwd(),
      'src/infraestructura/postgres/generated/contract.json',
    );
    expect(pasos.at(-1)?.to.replace('sha256:', '')).toBe(
      contrato.storage.storageHash.replace('sha256:', ''),
    );
  });
});
