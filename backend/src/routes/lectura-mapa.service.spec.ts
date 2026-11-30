import { LecturaMapaService } from './lectura-mapa.service.js';
import { agruparOfertas } from './rutas-mapa.js';
import type { MetricsService } from '../metrics/metrics.service.js';
import type {
  DeckGlArcRoute,
  GlobalConnection,
  RoutesService,
} from './routes.service.js';
import { puntualidadRuta } from '../metrics/domain/puntualidad-ruta.js';

const extremo = (id: string) => ({
  id,
  icao: null,
  iata: id.toUpperCase(),
  nombre: id,
  ciudad: null,
  pais: 'País',
  codigoIsoPais: null,
  coordenadas: [0, 0] as [number, number],
});
const oferta = (
  id: string,
  origen: string,
  destino: string,
  aerolinea = 'Uno',
  escalas = 0,
): DeckGlArcRoute => ({
  id,
  rutaId: `${origen}-${destino}`,
  origen: extremo(origen),
  destino: extremo(destino),
  aerolinea: { iata: aerolinea.slice(0, 2), nombre: aerolinea },
  distanciaKm: 10,
  distanciaNm: 5.4,
  escalas,
});

describe('agruparOfertas', () => {
  it('agrupa por par dirigido y escalas sin repetir aerolíneas', () => {
    const rutas = agruparOfertas([
      oferta('1', 'a', 'b', 'Uno'),
      oferta('2', 'a', 'b', 'Dos'),
      oferta('3', 'a', 'b', 'Uno'),
      oferta('4', 'b', 'a', 'Uno'),
      oferta('5', 'a', 'b', 'Uno', 1),
    ]);
    expect(rutas.map(({ id, aerolineas }) => [id, aerolineas.length])).toEqual([
      ['a/b/0', 2],
      ['b/a/0', 1],
      ['a/b/1', 1],
    ]);
  });
});

describe('LecturaMapaService', () => {
  const leerPuntualidad = jest.fn();
  const routes = { explore: jest.fn(), global: jest.fn() };
  const service = new LecturaMapaService(
    routes as unknown as RoutesService,
    { leerPuntualidad } as unknown as MetricsService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    leerPuntualidad.mockImplementation(() =>
      Promise.resolve({
        periodo: '2026-08',
        aerolinea: null,
        deAerolineas: () =>
          new Map([
            ['Un', { otp15: 40, nivel: 'BAJA' }],
            ['Do', { otp15: 90, nivel: 'ALTA' }],
          ]),
        de: (par?: { origenId: string }) =>
          puntualidadRuta(
            '2026-08',
            null,
            par?.origenId === 'a'
              ? {
                  vuelosTotales: 4,
                  otp15: 0,
                }
              : undefined,
          ),
      }),
    );
  });

  it('devuelve período y resultado clasificados por el backend', async () => {
    routes.explore.mockResolvedValue([
      oferta('1', 'a', 'b'),
      oferta('2', 'b', 'a'),
      oferta('3', 'a', 'c', 'Uno', 1),
    ]);
    const lectura = await service.explorar({ origenId: 'a', periodo: '' });
    expect(leerPuntualidad).toHaveBeenCalledWith(
      { origenId: 'a', periodo: '' },
      [
        { origenId: 'a', destinoId: 'b' },
        { origenId: 'b', destinoId: 'a' },
      ],
    );
    expect(lectura.periodo).toBe('2026-08');
    expect(lectura.rutas.map((r) => r.puntualidad)).toEqual([
      expect.objectContaining({
        periodo: '2026-08',
        resultado: { otp15: 0, nivel: 'BAJA' },
      }),
      expect.objectContaining({
        resultado: { otp15: null, nivel: 'SIN_DATOS' },
      }),
      expect.objectContaining({
        resultado: { otp15: null, nivel: 'SIN_DATOS' },
      }),
    ]);
  });

  it('ordena las aerolíneas por su OTP individual y deja al final las que no tienen', async () => {
    routes.explore.mockResolvedValue([
      oferta('1', 'a', 'b', 'Uno'),
      oferta('2', 'a', 'b', 'Tres'),
      oferta('3', 'a', 'b', 'Dos'),
    ]);
    const lectura = await service.explorar({ origenId: 'a', periodo: '' });
    expect(
      lectura.rutas[0]?.aerolineas.map((a) => [a.nombre, a.puntualidad.otp15]),
    ).toEqual([
      ['Dos', 90],
      ['Uno', 40],
      ['Tres', null],
    ]);
  });

  it('elige una ruta por conexión global: la ida o, si falta, la vuelta', async () => {
    const conexiones: GlobalConnection[] = [
      {
        id: 'a/b',
        origenId: 'a',
        destinoId: 'b',
        ida: [oferta('1', 'a', 'b')],
        vuelta: [oferta('2', 'b', 'a')],
      },
      {
        id: 'c/d',
        origenId: 'c',
        destinoId: 'd',
        ida: [],
        vuelta: [oferta('3', 'd', 'c')],
      },
    ];
    routes.global.mockResolvedValue(conexiones);
    const lectura = await service.globales({ mode: 'global', limit: 50 });
    expect(lectura.rutas.map((r) => r.id)).toEqual(['a/b/0', 'd/c/0']);
  });
});
