import { describe, expect, it } from 'vitest';
import { describirProgramacion, nombreZona } from '../../app/features/etl-monitoring/utils/programacion';

describe('describirProgramacion', () => {
  it.each([
    ['', 'UTC', 'Solo manual'],
    ['30 3 * * *', 'UTC', 'Todos los días a las 03:30 (hora UTC)'],
    ['0 4 1 * *', 'UTC', 'El día 1 de cada mes a las 04:00 (hora UTC)'],
    ['0 4 15 * *', 'America/Argentina/Buenos_Aires', 'El día 15 de cada mes a las 04:00 (hora Buenos Aires)'],
    ['5 22 * * 0', 'UTC', 'Los domingos a las 22:05 (hora UTC)'],
    ['*/15 * * * *', 'UTC', 'Cada 15 minutos'],
    ['0 */6 * * *', 'UTC', 'Cada 6 horas'],
    ['0 4 1 1 *', 'UTC', 'Programación personalizada'],
    ['0 4 * * 1-5', 'UTC', 'Programación personalizada'],
  ])('%s (%s) → %s', (cron, zona, texto) => {
    expect(describirProgramacion(cron, zona)).toBe(texto);
  });

  it('nombra la zona por su ciudad', () => {
    expect(nombreZona('America/New_York')).toBe('New York');
    expect(nombreZona(undefined)).toBe('UTC');
  });
});
