import type { InformeTramoOag } from './alcance-oag.js';
import {
  aerolineasDeCarga,
  esProgresoTramos,
  estimarCargaOag,
  paginasRestantesOag,
} from './seguimiento-oag.js';

const tramo = (
  estado: InformeTramoOag['estado'],
  paginas: number,
  paginasEsperadas: number | null,
  aerolineas: InformeTramoOag['aerolineas'] = {},
): InformeTramoOag => ({
  origenId: 'o',
  destinoId: 'd',
  origenCodigo: 'EZE',
  destinoCodigo: 'COR',
  estado,
  paginas,
  paginasEsperadas,
  filas: 0,
  filasEsperadas: null,
  descartadas: 0,
  hasta: null,
  aerolineas,
});

const progreso = (tramos: InformeTramoOag[]) => ({
  tramos,
  paginas: 0,
  filas: 0,
  descartadas: 0,
  repeticiones: 0,
});

describe('Seguimiento de la carga OAG', () => {
  it('estima los tramos pendientes con el promedio de páginas anunciadas', () => {
    const tramos = [
      tramo('completo', 10, 10),
      tramo('leyendo', 5, 30),
      tramo('pendiente', 0, null),
    ];
    // Leyendo: faltan 25; pendiente: promedio (10 + 30) / 2 = 20.
    expect(paginasRestantesOag(tramos)).toBe(45);
  });

  it('no estima sin ningún total anunciado', () => {
    expect(paginasRestantesOag([tramo('pendiente', 0, null)])).toBeNull();
    expect(
      estimarCargaOag(progreso([tramo('leyendo', 2, null)]), 100, 6100),
    ).toBeNull();
  });

  it('la cuota del mes acota las llamadas y el tiempo', () => {
    const enCurso = progreso([tramo('leyendo', 0, 50)]);
    expect(estimarCargaOag(enCurso, 20, 6000)).toEqual({
      paginasRestantes: 50,
      llamadas: 20,
      cortaPorCuota: true,
      etaMs: 120_000,
    });
    expect(estimarCargaOag(enCurso, null, 6000)).toMatchObject({
      llamadas: 50,
      cortaPorCuota: false,
    });
  });

  it('suma las filas por aerolínea de todos los tramos', () => {
    expect(
      aerolineasDeCarga([
        tramo('completo', 1, 1, { AR: { filas: 3, descartadas: 0 } }),
        tramo('parcial', 1, 2, {
          AR: { filas: 2, descartadas: 0 },
          ZZ: { filas: 0, descartadas: 7 },
        }),
      ]),
    ).toEqual([
      { codigo: 'ZZ', filas: 0, descartadas: 7 },
      { codigo: 'AR', filas: 5, descartadas: 0 },
    ]);
  });

  it('reconoce el progreso por tramos entre lo que informa BullMQ', () => {
    expect(esProgresoTramos(progreso([]))).toBe(true);
    expect(esProgresoTramos(40)).toBe(false);
    expect(esProgresoTramos(null)).toBe(false);
  });
});
