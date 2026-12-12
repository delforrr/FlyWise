import { validarProgramacion } from '../../ingesta/servicios/programacion-servicio.js';
import { PROGRAMACION_OAG } from '../oag/aplicacion/campania-oag.js';
import { SERVICIO_BTS } from './servicio-bts.js';

describe('SERVICIO_BTS', () => {
  it('se programa el día 7 de cada mes, activo y con un cron válido', () => {
    expect(() => validarProgramacion(SERVICIO_BTS)).not.toThrow();
    expect(SERVICIO_BTS.expresionCron.split(' ').slice(2, 4)).toEqual([
      '7',
      '*',
    ]);
    expect(SERVICIO_BTS.zonaHoraria).toBe(PROGRAMACION_OAG.zonaHoraria);
    expect(SERVICIO_BTS.pausado).toBe(false);
  });
});
