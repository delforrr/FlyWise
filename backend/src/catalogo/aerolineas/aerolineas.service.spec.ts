import {
  mockCollection,
  mockDatabase,
} from '../../../test/helpers/prisma-mock.js';
import { Test, TestingModule } from '@nestjs/testing';
import { AerolineasService } from './aerolineas.service.js';
import { AerolineasRepository } from './aerolineas.repository.js';
import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';
import { NotFoundException } from '@nestjs/common';

// Ejercita el service junto con su repositorio real sobre una base simulada.
describe('AerolineasService', () => {
  let service: AerolineasService;
  let prismaService: {
    models: {
      Aerolinea: ReturnType<typeof mockCollection>;
      Aeropuerto: ReturnType<typeof mockCollection>;
      Pais: ReturnType<typeof mockCollection>;
    };
    db: ReturnType<typeof mockDatabase> & {
      sql: { public: { aerolineas: unknown } };
    };
  };

  const mockAirline = {
    id: 'aerolinea-uuid-1',
    nombre: 'Aerolineas Argentinas',
    iata: 'AR',
    icao: 'ARG',
    paisId: 'pais-uuid-1',
    activa: true,
  };

  beforeEach(async () => {
    const query = {
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      offset: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      build: jest.fn().mockReturnThis(),
    };
    prismaService = {
      models: {
        Aerolinea: mockCollection(),
        Aeropuerto: mockCollection(),
        Pais: mockCollection(),
      },
      db: { ...mockDatabase(), sql: { public: { aerolineas: query } } },
    };
    prismaService.models.Aerolinea.all.mockResolvedValue([mockAirline]);
    prismaService.models.Pais.all.mockResolvedValue([
      { id: 'pais-uuid-1', nombre: 'Argentina' },
    ]);
    prismaService.db.query
      .mockResolvedValueOnce([mockAirline])
      .mockResolvedValueOnce([{ total: 1 }]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AerolineasService,
        AerolineasRepository,
        {
          provide: PrismaService,
          useValue: prismaService,
        },
      ],
    }).compile();

    service = module.get<AerolineasService>(AerolineasService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('listar', () => {
    it('should return paginated aerolineas', async () => {
      const res = await service.listar({ page: 1, limit: 10 });
      expect(prismaService.db.query).toHaveBeenCalledTimes(2);
      expect(res.datos).toEqual([{ ...mockAirline, pais: 'Argentina' }]);
      expect(res.total).toBe(1);
    });
  });

  describe('buscarPorCodigo', () => {
    it('should return aerolinea by IATA code', async () => {
      prismaService.models.Aerolinea.all.mockResolvedValue([mockAirline]);
      const res = await service.buscarPorCodigo('AR');
      expect(prismaService.models.Aerolinea.all).toHaveBeenCalled();
      expect(res).toEqual(mockAirline);
    });

    it('should throw NotFoundException if aerolinea is not found', async () => {
      prismaService.models.Aerolinea.all.mockResolvedValue([]);
      await expect(service.buscarPorCodigo('XX')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
