import { ejecutaApi, ejecutaWorker, rolProceso, soloWorker } from './rol.js';

describe('rol del proceso', () => {
  const original = process.env.FLYWISE_ROL;
  afterEach(() => {
    if (original === undefined) delete process.env.FLYWISE_ROL;
    else process.env.FLYWISE_ROL = original;
  });

  it.each([
    ['api', true, false],
    ['worker', false, true],
    ['todo', true, true],
  ])('%s: api=%s worker=%s', (rol, api, worker) => {
    process.env.FLYWISE_ROL = rol;
    expect([ejecutaApi(), ejecutaWorker()]).toEqual([api, worker]);
  });

  it('soloWorker omite los procesadores en la API y los conserva en el worker', () => {
    process.env.FLYWISE_ROL = 'api';
    expect(soloWorker('p1', 'p2')).toEqual([]);
    process.env.FLYWISE_ROL = 'worker';
    expect(soloWorker('p1', 'p2')).toEqual(['p1', 'p2']);
  });

  it('rechaza un rol desconocido', () => {
    process.env.FLYWISE_ROL = 'otro';
    expect(() => rolProceso()).toThrow(/FLYWISE_ROL/);
  });
});
