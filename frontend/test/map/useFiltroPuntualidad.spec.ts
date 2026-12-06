import { describe, expect, it } from 'vitest';
import { claveFiltroPuntualidad, consultaDeFiltro, RIESGO_SIN_FILTRO } from '../../app/features/map/composables/useFiltroPuntualidad';

describe('consultaDeFiltro', () => {
  it('omite lo que no filtra: fecha vacía, todas las aerolíneas y riesgo desactivado', () => {
    expect(consultaDeFiltro({ fecha: '', aerolineaId: '', riesgoMaximo: RIESGO_SIN_FILTRO }))
      .toEqual({ fecha: undefined, aerolineaId: undefined, riesgoMaximo: undefined });
  });

  it('envía la fecha de viaje, la aerolínea y el riesgo máximo activos, incluso 0', () => {
    expect(consultaDeFiltro({ fecha: '2027-03-15', aerolineaId: 'ar', riesgoMaximo: 0 }))
      .toEqual({ fecha: '2027-03-15', aerolineaId: 'ar', riesgoMaximo: 0 });
  });

  it('la clave cambia con cada componente del filtro', () => {
    const base = { fecha: '', aerolineaId: '', riesgoMaximo: 100 };
    const claves = [base, { ...base, fecha: '2027-03-15' }, { ...base, aerolineaId: 'ar' }, { ...base, riesgoMaximo: 35 }]
      .map(claveFiltroPuntualidad);
    expect(new Set(claves).size).toBe(4);
  });
});
