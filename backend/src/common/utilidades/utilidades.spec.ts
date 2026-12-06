import { enLotes } from './lotes.js';
import { desplazamiento } from './paginacion.js';

describe('Utilidades de lotes y paginación', () => {
  it('parte en tramos y conserva el resto al final', () => {
    expect(enLotes([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(enLotes([], 2)).toEqual([]);
  });
  it('calcula el desplazamiento desde la página 1', () => {
    expect(desplazamiento({ pagina: 1, limite: 20 })).toBe(0);
    expect(desplazamiento({ pagina: 3, limite: 20 })).toBe(40);
  });
});
