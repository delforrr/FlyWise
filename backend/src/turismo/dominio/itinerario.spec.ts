import {
  armarItinerario,
  type AtraccionRankeada,
  candidatasItinerario,
  rankearAtracciones,
} from './itinerario.js';

const listado = (
  nombre: string,
  extra: { lat?: number | null; lon?: number | null; wikidata?: string } = {},
) => ({
  nombre,
  descripcion: null,
  url: null,
  lat: 0,
  lon: 0,
  ...extra,
});

/** Atracciones sobre una recta: la distancia entre dos es la diferencia de `lon`. */
const enRecta = (posiciones: number[]): AtraccionRankeada[] =>
  posiciones.map((lon, i) => ({
    nombre: `A${i}`,
    descripcion: null,
    url: null,
    lat: 0,
    lon,
    clave: 'ver',
    archivo: null,
    wikidata: null,
    popularidad: 100 - i,
  }));
const distanciaEn =
  (atracciones: AtraccionRankeada[]) => (a: number, b: number) =>
    Math.abs(atracciones[a].lon - atracciones[b].lon);
const nombres = (dias: { paradas: { nombre: string }[] }[]) =>
  dias.map((d) => d.paradas.map((p) => p.nombre));

describe('candidatasItinerario', () => {
  it('toma «Ver» y luego «Hacer» con coordenadas, sin repetir nombre ni entidad', () => {
    const candidatas = candidatasItinerario([
      { clave: 'comer', listados: [listado('Parrilla')] },
      {
        clave: 'hacer',
        listados: [
          listado('Tango'),
          listado('Museo Ópera', { wikidata: 'Q1' }),
        ],
      },
      {
        clave: 'ver',
        listados: [
          listado('Museo Opera', { wikidata: 'Q1' }),
          listado('Sin ubicación', { lat: null }),
          listado('Obelisco'),
        ],
      },
    ]);
    expect(candidatas.map((c) => [c.nombre, c.clave])).toEqual([
      ['Museo Opera', 'ver'],
      ['Obelisco', 'ver'],
      ['Tango', 'hacer'],
    ]);
  });
});

describe('rankearAtracciones', () => {
  it('ordena por sitelinks y a igualdad conserva el orden de la guía', () => {
    const candidatas = candidatasItinerario([
      {
        clave: 'ver',
        listados: [
          listado('Plaza', { lat: 1 }),
          listado('Catedral', { lat: 2, wikidata: 'Q2' }),
          listado('Puerto', { lat: 3 }),
        ],
      },
    ]);
    const rankeadas = rankearAtracciones(candidatas, { Q2: 40 });
    expect(rankeadas.map((r) => [r.nombre, r.popularidad])).toEqual([
      ['Catedral', 40],
      ['Plaza', 0],
      ['Puerto', 0],
    ]);
  });
});

describe('armarItinerario', () => {
  it('agrupa por cercanía y arranca cada día por la más popular que queda', () => {
    // Dos zonas: 0–2 km y 50–52 km. Las dos más populares están en zonas distintas.
    const atracciones = enRecta([0, 50, 1, 51, 2, 52, 3, 53]);
    const dias = armarItinerario(atracciones, 2, distanciaEn(atracciones));
    expect(nombres(dias)).toEqual([
      ['A0', 'A2', 'A4', 'A6'],
      ['A1', 'A3', 'A5', 'A7'],
    ]);
    expect(dias[0].paradas.map((p) => p.kmDesdeAnterior)).toEqual([
      null,
      1,
      1,
      1,
    ]);
    expect(dias[0].km).toBe(3);
  });

  it('usa solo las más populares: cuatro paradas por día', () => {
    const atracciones = enRecta([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const dias = armarItinerario(atracciones, 2, distanciaEn(atracciones));
    expect(dias.flatMap((d) => d.paradas).length).toBe(8);
    expect(nombres(dias).flat()).not.toContain('A8');
  });

  it('con pocas atracciones reparte menos por día y no inventa días vacíos', () => {
    const tres = enRecta([0, 1, 2]);
    expect(nombres(armarItinerario(tres, 3, distanciaEn(tres)))).toEqual([
      ['A0'],
      ['A1'],
      ['A2'],
    ]);
    expect(
      nombres(armarItinerario(tres.slice(0, 2), 5, distanciaEn(tres))),
    ).toEqual([['A0'], ['A1']]);
    const cinco = enRecta([0, 1, 2, 3, 4]);
    expect(
      armarItinerario(cinco, 2, distanciaEn(cinco)).map(
        (d) => d.paradas.length,
      ),
    ).toEqual([3, 2]);
    expect(armarItinerario([], 3, () => 0)).toEqual([]);
  });

  it('recorre el día de la más popular a la más cercana, sin volver sobre sus pasos', () => {
    const atracciones = enRecta([5, 0, 6, 1]);
    const [dia] = armarItinerario(atracciones, 1, distanciaEn(atracciones));
    expect(dia.paradas.map((p) => p.lon)).toEqual([5, 6, 1, 0]);
    expect(dia.km).toBe(1 + 5 + 1);
  });
});
