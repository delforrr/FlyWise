import { expect, it } from 'vitest';
import { resumirMotivos } from '~/features/etl/utils/motivosDescarte';

it('agrupa los motivos y los explica del más frecuente al menos', () => {
  const resumen = resumirMotivos([
    { motivo: 'tipo: instalación sin aeropuerto operativo' },
    { motivo: 'endpoints: ausentes, ambiguos o iguales' },
    { motivo: 'endpoints: ausentes, ambiguos o iguales' },
  ]);
  expect(resumen.map(g => g.cantidad)).toEqual([2, 1]);
  expect(resumen[0]!.accion).toContain('países y aeropuertos');
});
