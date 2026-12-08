import { jest } from '@jest/globals';
import { createDatabase } from '../../infraestructura/postgres/db.js';
import {
  mockCollection,
  mockDatabase,
} from '../../../test/helpers/prisma-mock.js';
import { Test, TestingModule } from '@nestjs/testing';
import { RutasService } from './rutas.service.js';
import { proveedoresRutas } from './proveedores-rutas.js';
import { PopularidadRutasRepository } from './popularidad-rutas.repository.js';
import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';
import { NotFoundException } from '@nestjs/common';

// Ejercita el service junto con sus repositorios reales sobre una base simulada.
describe('RutasService', () => {
  let service: RutasService;
  let prismaService: {
    models: {
      OfertaRuta: ReturnType<typeof mockCollection>;
      Aeropuerto: ReturnType<typeof mockCollection>;
      Ruta: ReturnType<typeof mockCollection>;
    };
    db: Omit<ReturnType<typeof mockDatabase>, 'raw'> &
      Pick<ReturnType<typeof createDatabase>, 'raw' | 'sql' | 'toSql'>;
  };

  const flatRoute = {
    id: 'route-uuid-1',
    codigoAerolinea: 'AR',
    escalas: 0,
    distanciaKm: 7098.5,
    popularityScore: 18.2,
    origen: {
      id: 'airport-a',
      iata: 'EZE',
      nombre: 'Ministro Pistarini',
      ciudad: 'Buenos Aires',
      nombrePais: 'Argentina',
      latitud: -34.8222,
      longitud: -58.5358,
    },
    destino: {
      id: 'airport-b',
      iata: 'MIA',
      nombre: 'Miami International Aeropuerto',
      ciudad: 'Miami',
      nombrePais: 'United States',
      latitud: 25.7959,
      longitud: -80.2906,
    },
    aerolinea: {
      iata: 'AR',
      nombre: 'Aerolineas Argentinas',
    },
  };

  function oferta<
    T extends {
      origen: typeof flatRoute.origen;
      destino: typeof flatRoute.destino;
    },
  >(row: T) {
    return {
      ...row,
      rutaId: 'canonical-id',
      ruta: {
        origen: row.origen,
        destino: row.destino,
        origenId: row.origen.id,
        destinoId: row.destino.id,
      },
    };
  }
  const mockRoute = oferta(flatRoute);
  const leerPares = jest.fn<PopularidadRutasRepository['leerPares']>();

  const { raw, sql, toSql } = createDatabase(
    'postgresql://localhost/flywise_test',
  );

  beforeEach(async () => {
    prismaService = {
      models: {
        OfertaRuta: mockCollection(),
        Aeropuerto: mockCollection(),
        Ruta: mockCollection(),
      },
      db: { ...mockDatabase(), raw, sql, toSql },
    };
    prismaService.models.Aeropuerto.all
      .mockResolvedValueOnce([{ id: 'airport-a' }])
      .mockResolvedValueOnce([{ id: 'airport-b' }]);
    prismaService.models.OfertaRuta.all.mockResolvedValue([mockRoute]);
    // Cantidad de rutas por aeropuerto de origen; sin datos, todas empatan en 0.
    prismaService.db.orm.public.Aeropuerto.all.mockResolvedValue([]);
    prismaService.db.query.mockResolvedValue([
      { id: mockRoute.id, distanciaKm: 7098.5 },
    ]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ...proveedoresRutas,
        {
          provide: PrismaService,
          useValue: prismaService,
        },
      ],
    })
      .overrideProvider(PopularidadRutasRepository)
      .useValue({ leerPares })
      .compile();

    service = module.get<RutasService>(RutasService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('explorar', () => {
    it('should return rutas formatted as Deck.gl arcs', async () => {
      const res = await service.explorar({ limit: 10 });

      expect(prismaService.models.OfertaRuta.all).toHaveBeenCalled();
      expect(res).toHaveLength(1);
      expect(res[0].origen.coordenadas).toEqual([-58.5358, -34.8222]);
      expect(res[0].destino.coordenadas).toEqual([-80.2906, 25.7959]);
      expect(res[0].distanciaKm).toBe(7098.5);
      expect(res[0].distanciaNm).toBeCloseTo(7098.5 / 1.852, 0);
    });
  });

  it('ranks offers by the connectivity of their origin and keeps only the limit', async () => {
    const deOrigen = (id: string, origenId: string) => ({
      ...oferta({
        ...flatRoute,
        origen: { ...flatRoute.origen, id: origenId },
      }),
      id,
    });
    const [a, b, c] = [
      deOrigen('a', 'airport-a'),
      deOrigen('b', 'airport-b'),
      deOrigen('c', 'airport-c'),
    ];
    // Candidatas, y luego el detalle de las dos elegidas (en cualquier orden).
    prismaService.models.OfertaRuta.all
      .mockResolvedValueOnce([a, b, c])
      .mockResolvedValueOnce([c, b]);
    prismaService.db.orm.public.Aeropuerto.all.mockResolvedValue([
      { id: 'airport-a', rutasOrigen: 1, rutasDestino: 0 },
      { id: 'airport-b', rutasOrigen: 5, rutasDestino: 2 },
      { id: 'airport-c', rutasOrigen: 3, rutasDestino: 0 },
    ]);
    prismaService.db.query.mockResolvedValue(
      ['b', 'c'].map((id) => ({ id, distanciaKm: 1 })),
    );
    const rutas = await service.explorar({ limit: 2 });
    expect(rutas.map((r) => r.id)).toEqual(['b', 'c']);
  });

  it('returns all operadores in both directions when incluirRegreso is requested', async () => {
    prismaService.models.Ruta.all.mockResolvedValue([
      { id: 'route-a-b' },
      { id: 'route-b-a' },
    ]);
    const back = {
      ...mockRoute,
      id: 'back',
      origen: mockRoute.destino,
      destino: mockRoute.origen,
    };
    prismaService.models.OfertaRuta.all.mockResolvedValue([
      mockRoute,
      oferta(back),
    ]);
    prismaService.db.query.mockResolvedValue([
      { id: mockRoute.id, distanciaKm: 100 },
      { id: 'back', distanciaKm: 100 },
    ]);
    // La ida sale de un origen con más rutas, así que va primero.
    prismaService.db.orm.public.Aeropuerto.all.mockResolvedValue([
      { id: 'airport-a', rutasOrigen: 4, rutasDestino: 1 },
      { id: 'airport-b', rutasOrigen: 1, rutasDestino: 1 },
    ]);
    const result = await service.explorar({
      origenId: 'airport-a',
      destinoId: 'airport-b',
      incluirRegreso: true,
    });
    expect(result.map((r) => r.origen.id)).toEqual(['airport-a', 'airport-b']);
    expect(prismaService.models.OfertaRuta.limit).not.toHaveBeenCalled();
    await expect(service.explorar({ incluirRegreso: true })).rejects.toThrow(
      'requiere origen y destino',
    );
  });

  it('groups selected pairs in ranking order and retains each direction and operator', async () => {
    const secondOperator = {
      ...mockRoute,
      id: 'operator2',
      aerolinea: { iata: 'ZZ', nombre: 'Second' },
    };
    const back = {
      ...mockRoute,
      id: 'back',
      origen: mockRoute.destino,
      destino: mockRoute.origen,
    };
    const aeropuerto = (id: string) => ({
      id,
      codigo: id,
      iata: id,
      paisId: 'ar',
      codigoIso: 'AR',
      conexiones: 1,
    });
    leerPares.mockResolvedValue([
      {
        a: aeropuerto('airport-a'),
        b: aeropuerto('airport-b'),
        aerolineas: 2,
        ida: true,
        vuelta: true,
      },
    ]);
    prismaService.models.Ruta.all.mockResolvedValue([
      { id: 'ida', origenId: 'airport-a', destinoId: 'airport-b' },
      { id: 'vuelta', origenId: 'airport-b', destinoId: 'airport-a' },
    ]);
    prismaService.models.OfertaRuta.all
      .mockReset()
      .mockResolvedValueOnce([
        { id: mockRoute.id, rutaId: 'ida' },
        { id: 'operator2', rutaId: 'ida' },
        { id: 'back', rutaId: 'vuelta' },
      ])
      .mockResolvedValueOnce([oferta(back), mockRoute, secondOperator]);
    prismaService.db.query.mockResolvedValue(
      [mockRoute, secondOperator, back].map((r) => ({
        id: r.id,
        distanciaKm: 100,
      })),
    );
    const result = await service.globales({ mode: 'global', limit: 10 });
    expect(result).toHaveLength(1);
    expect(result[0].ida.map((r) => r.aerolinea.iata)).toEqual(['AR', 'ZZ']);
    expect(result[0].vuelta[0].origen.id).toBe('airport-b');
  });

  it('returns an empty global result without fetching offers or distances', async () => {
    leerPares.mockResolvedValue([]);
    expect(await service.globales({ mode: 'global', limit: 50 })).toEqual([]);
    expect(prismaService.models.OfertaRuta.all).not.toHaveBeenCalled();
    expect(prismaService.db.query).not.toHaveBeenCalled();
  });

  it('rejects identical paises and continents for directional filters', async () => {
    await expect(
      service.globales({
        mode: 'paises',
        limit: 10,
        paisOrigenId: 'same',
        paisDestinoId: 'same',
      }),
    ).rejects.toThrow('dos lugares diferentes');
    await expect(
      service.globales({
        mode: 'continents',
        limit: 10,
        continenteOrigen: 'SA',
        continenteDestino: 'SA',
      }),
    ).rejects.toThrow('dos lugares diferentes');
  });

  it('uses one PostGIS query for distances without persisted cache and derives nautical miles', async () => {
    prismaService.models.OfertaRuta.all.mockResolvedValue([
      { ...mockRoute, distanciaKm: null },
      { ...mockRoute, id: 'second', distanciaKm: null },
    ]);
    prismaService.db.query.mockResolvedValue([
      { id: mockRoute.id, distanciaKm: 7098.5 },
      { id: 'second', distanciaKm: 1000 },
    ]);
    const rutas = await service.explorar({});
    expect(prismaService.db.query).toHaveBeenCalledTimes(1);
    expect(rutas.map((route) => route.distanciaKm)).toEqual([7098.5, 1000]);
    expect(rutas[1].distanciaNm).toBe(540);
  });

  describe('buscarDirecta', () => {
    it('should return route details and aerolinea operadores', async () => {
      const res = await service.buscarDirecta({
        origen: 'EZE',
        destino: 'MIA',
      });

      expect(prismaService.models.OfertaRuta.all).toHaveBeenCalled();
      expect(res.origen.iata).toBe('EZE');
      expect(res.destino.iata).toBe('MIA');
      expect(res.cantidadOperadores).toBe(1);
      expect(res.operadores[0].nombreAerolinea).toBe('Aerolineas Argentinas');
    });

    it('should throw NotFoundException when no direct rutas exist', async () => {
      prismaService.models.OfertaRuta.all.mockResolvedValue([]);

      await expect(
        service.buscarDirecta({ origen: 'EZE', destino: 'HND' }),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
