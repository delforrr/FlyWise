import { LecturaMapaService } from './lectura-mapa.service.js';
import { agruparOfertas } from './rutas-mapa.js';
import type { OtpService } from './otp.service.js';
import type {
  DeckGlArcRoute,
  GlobalConnection,
  RutasService,
} from '../../catalogo/rutas/rutas.service.js';
import { puntualidadRuta } from './dominio/puntualidad-ruta.js';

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
  const resolverPeriodo = jest.fn();
  const routes = { explorar: jest.fn(), globales: jest.fn() };
  const service = new LecturaMapaService(
    routes as unknown as RutasService,
    { leerPuntualidad, resolverPeriodo } as unknown as OtpService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    leerPuntualidad.mockImplementation(() =>
      Promise.resolve({
        periodo: '2026-08',
        aerolinea: null,
        deAerolineas: () =>
          new Map([
            [
              'Un',
              {
                otp15: 40,
                nivel: 'BAJA',
                tasaCancelacion: 12,
                demoraPromedioMin: 30,
              },
            ],
            [
              'Do',
              {
                otp15: 90,
                nivel: 'ALTA',
                tasaCancelacion: 1,
                demoraPromedioMin: 4,
              },
            ],
          ]),
        de: (par?: { origenId: string }) =>
          puntualidadRuta(
            '2026-08',
            null,
            par?.origenId === 'a'
              ? {
                  vuelosTotales: 4,
                  otp15: 0,
                  tasaCancelacion: 25,
                  demoraPromedioMin: 42.5,
                }
              : undefined,
          ),
      }),
    );
  });

  it('devuelve período y resultado clasificados por el backend', async () => {
    routes.explorar.mockResolvedValue([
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
        resultado: {
          otp15: 0,
          nivel: 'BAJA',
          tasaCancelacion: 25,
          demoraPromedioMin: 42.5,
        },
      }),
      expect.objectContaining({
        resultado: {
          otp15: null,
          nivel: 'SIN_DATOS',
          tasaCancelacion: null,
          demoraPromedioMin: null,
        },
      }),
      expect.objectContaining({
        resultado: {
          otp15: null,
          nivel: 'SIN_DATOS',
          tasaCancelacion: null,
          demoraPromedioMin: null,
        },
      }),
    ]);
  });

  it('ordena las aerolíneas por su OTP individual y deja al final las que no tienen', async () => {
    routes.explorar.mockResolvedValue([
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
    routes.globales.mockResolvedValue(conexiones);
    const lectura = await service.globales({ mode: 'global', limit: 50 });
    expect(lectura.rutas.map((r) => r.id)).toEqual(['a/b/0', 'd/c/0']);
  });

  it.each([
    ['global', 'a/z/0'],
    ['domestic', 'a/z/0'],
    ['paises', 'z/a/0'],
  ] as const)(
    'en modo %s, con datos solo en la vuelta, muestra %s',
    async (mode, id) => {
      routes.globales.mockResolvedValue([
        {
          id: 'a/z',
          origenId: 'z',
          destinoId: 'a',
          ida: [oferta('1', 'z', 'a')],
          vuelta: [oferta('2', 'a', 'z')],
        },
      ]);
      const lectura = await service.globales({ mode, limit: 50 });
      expect(lectura.rutas.map((r) => r.id)).toEqual([id]);
    },
  );

  it('pasa al catálogo el período resuelto junto con el riesgo máximo', async () => {
    resolverPeriodo.mockResolvedValue('2026-08');
    routes.explorar.mockResolvedValue([oferta('1', 'a', 'b')]);
    await service.explorar({
      origenId: 'a',
      riesgoMaximo: 30,
      fecha: '2027-08-01',
    });
    expect(routes.explorar).toHaveBeenCalledWith(
      expect.objectContaining({ riesgoMaximo: 30 }),
      { periodo: '2026-08', riesgoMaximo: 30 },
    );
  });

  it('sin filtro de riesgo no resuelve el período aparte', async () => {
    routes.globales.mockResolvedValue([]);
    await service.globales({ mode: 'global', limit: 50 });
    expect(resolverPeriodo).not.toHaveBeenCalled();
    expect(routes.globales).toHaveBeenCalledWith(expect.anything(), undefined);
  });

  it('con riesgo y sin período publicado no hay rutas con métrica', async () => {
    resolverPeriodo.mockResolvedValue(null);
    const lectura = await service.globales({
      mode: 'global',
      limit: 50,
      riesgoMaximo: 10,
    });
    expect(routes.globales).not.toHaveBeenCalled();
    expect(lectura.rutas).toEqual([]);
  });
});
