import { createDatabase } from '../infrastructure/postgres/db.js';
import {
  mockCollection,
  mockDatabase,
} from '../../test/helpers/prisma-mock.js';
import { Test, TestingModule } from '@nestjs/testing';
import { AirportsService } from './airports.service.js';
import { PrismaService } from '../infrastructure/postgres/prisma.service.js';
import { NotFoundException } from '@nestjs/common';

describe('AirportsService', () => {
  let service: AirportsService;
  let prismaService: {
    models: {
      Aerolinea: ReturnType<typeof mockCollection>;
      Aeropuerto: ReturnType<typeof mockCollection>;
      Pais: ReturnType<typeof mockCollection>;
    };
    db: Omit<ReturnType<typeof mockDatabase>, 'raw'> &
      Pick<ReturnType<typeof createDatabase>, 'raw' | 'sql' | 'toSql'> & {
        orm: {
          public: {
            Aeropuerto: ReturnType<typeof mockCollection>;
            Ruta: ReturnType<typeof mockCollection>;
          };
        };
      };
  };

  const mockAirport = {
    id: 'airport-uuid-1',
    nombre: 'Ministro Pistarini International Aeropuerto',
    ciudad: 'Buenos Aires',
    nombrePais: 'Argentina',
    codigoIsoPais: null,
    iata: 'EZE',
    icao: 'SAEZ',
    latitud: -34.8222,
    longitud: -58.5358,
    cantidadRutas: 120,
  };
  // Fila del modelo: el país llega normalizado como relación y la API lo aplana.
  const fila = ({
    nombrePais,
    codigoIsoPais,
    ...aeropuerto
  }: typeof mockAirport) => ({
    ...aeropuerto,
    pais: { nombre: nombrePais, codigoIso: codigoIsoPais },
  });

  const { raw, sql, toSql } = createDatabase(
    'postgresql://localhost/flywise_test',
  );

  beforeEach(async () => {
    prismaService = {
      models: {
        Aerolinea: mockCollection(),
        Aeropuerto: mockCollection(),
        Pais: mockCollection(),
      },
      db: {
        ...mockDatabase(),
        raw,
        sql,
        toSql,
        orm: {
          public: {
            ...mockDatabase().orm.public,
            Aeropuerto: mockCollection(),
            Ruta: mockCollection(),
          },
        },
      },
    };
    prismaService.models.Aeropuerto.all.mockResolvedValue([fila(mockAirport)]);
    prismaService.db.orm.public.Aeropuerto.all.mockResolvedValue([
      { id: mockAirport.id, rutasOrigen: 60, rutasDestino: 60 },
      { id: 'airport-uuid-2', rutasOrigen: 60, rutasDestino: 60 },
    ]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AirportsService,
        {
          provide: PrismaService,
          useValue: prismaService,
        },
      ],
    }).compile();

    service = module.get<AirportsService>(AirportsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('search', () => {
    it('should query aeropuertos by search term and return results', async () => {
      const results = await service.search({ q: 'EZE', limit: 10 });

      expect(prismaService.models.Aeropuerto.all).toHaveBeenCalled();
      expect(results).toEqual([mockAirport]);
    });
  });

  // Fila liviana con la que se ordena: identidad y cantidad de rutas de salida y llegada.
  const candidata = (
    { id, nombre }: { id: string; nombre: string },
    rutasOrigen = 60,
    rutasDestino = 60,
  ) => ({ id, nombre, rutasOrigen, rutasDestino });

  it('prioritizes exact codes, removes duplicates and caps results', async () => {
    const other = { ...mockAirport, id: 'airport-uuid-2', iata: 'ABC' };
    prismaService.models.Aeropuerto.all
      .mockResolvedValueOnce([candidata(mockAirport)])
      .mockResolvedValueOnce([candidata(other, 90, 90), candidata(mockAirport)])
      .mockResolvedValueOnce([fila(other), fila(mockAirport)]);
    await expect(service.search({ q: ' eZe ', limit: 2 })).resolves.toEqual([
      mockAirport,
      other,
    ]);
  });

  it('falls back to name or city when short text has no exact code match', async () => {
    prismaService.models.Aeropuerto.all
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([candidata(mockAirport)]);
    await expect(service.search({ q: 'BUE', limit: 20 })).resolves.toEqual([
      mockAirport,
    ]);
    // Exactos, por nombre y detalle de los elegidos.
    expect(prismaService.models.Aeropuerto.all).toHaveBeenCalledTimes(3);
  });

  describe('findNearby', () => {
    it('should execute PostGIS raw query and return nearby aeropuertos', async () => {
      const mockNearby = [
        {
          ...mockAirport,
          distanciaKm: 25.4,
        },
      ];
      prismaService.db.query.mockResolvedValue(mockNearby);

      const results = await service.findNearby({
        lat: -34.6,
        lng: -58.4,
        radiusKm: 50,
      });

      expect(prismaService.db.query).toHaveBeenCalled();
      expect(results).toEqual(mockNearby);
      expect(results[0].distanciaKm).toBe(25.4);
    });
  });

  describe('findByCode', () => {
    it('should return airport when found by IATA or ICAO', async () => {
      prismaService.models.Aeropuerto.all.mockResolvedValue([
        { ...fila(mockAirport), rutasOrigen: [] },
      ]);

      const result = await service.findByCode('EZE');
      expect(prismaService.models.Aeropuerto.all).toHaveBeenCalled();
      expect(result).toEqual({ ...mockAirport, rutasOrigen: [] });
    });

    it('should throw NotFoundException when airport is not found', async () => {
      prismaService.models.Aeropuerto.all.mockResolvedValue([]);

      await expect(service.findByCode('XYZ')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
