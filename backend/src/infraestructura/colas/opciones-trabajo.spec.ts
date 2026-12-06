import { RETENCION_OAG, RETENCION_TRABAJO } from '../redis/redis.config.js';
import { opcionesTrabajo } from './opciones-trabajo.js';

describe('opcionesTrabajo', () => {
  it('usa retroceso exponencial y la retención de ejecuciones por defecto', () => {
    expect(opcionesTrabajo({ intentos: 3 })).toEqual({
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      ...RETENCION_TRABAJO,
    });
  });
  it('admite un retroceso y una retención propios', () => {
    expect(
      opcionesTrabajo({
        intentos: 5,
        retroceso: { type: 'oag' },
        retencion: RETENCION_OAG,
      }),
    ).toEqual({ attempts: 5, backoff: { type: 'oag' }, ...RETENCION_OAG });
  });
});
