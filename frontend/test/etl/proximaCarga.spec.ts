import { expect, it } from 'vitest';
import { proximaCarga } from '~/features/etl/utils/proximaCarga';
import type { ProcesoEtl } from '~/features/etl/types/etl';

const p = (nombre: string, proximaEjecucion: string | null, pausado = false) => ({ nombre, proximaEjecucion, pausado }) as ProcesoEtl;

it('anuncia la fuente activa que se carga antes', () => {
  expect(proximaCarga([
    p('Tarde', '2026-12-10T03:00:00Z'), p('Pausada', '2026-12-08T03:00:00Z', true), p('Antes', '2026-12-09T03:00:00Z'), p('Manual', null),
  ])).toMatch(/^Antes, /);
  expect(proximaCarga([p('Manual', null)])).toBeUndefined();
});
