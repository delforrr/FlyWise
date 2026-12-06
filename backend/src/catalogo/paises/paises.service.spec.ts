import {
  mockCollection,
  mockDatabase,
} from '../../../test/helpers/prisma-mock.js';
import { Test, TestingModule } from '@nestjs/testing';
import { PaisesService } from './paises.service.js';
import { PaisesRepository } from './paises.repository.js';
import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';
import { NotFoundException } from '@nestjs/common';

// Ejercita el service junto con su repositorio real sobre una base simulada.
describe('PaisesService', () => {
  let service: PaisesService;
  let prismaService: {
    models: {
      Aerolinea: ReturnType<typeof mockCollection>;
      Aeropuerto: ReturnType<typeof mockCollection>;
      Pais: ReturnType<typeof mockCollection>;
    };
    db: ReturnType<typeof mockDatabase>;
  };

  const mockCountry = {
    id: 'pais-uuid-1',
    nombre: 'Argentina',
    codigoIso: 'AR',
  };

  beforeEach(async () => {
    prismaService = {
      models: {
        Aerolinea: mockCollection(),
        Aeropuerto: mockCollection(),
        Pais: mockCollection(),
      },
      db: mockDatabase(),
    };
    prismaService.models.Pais.all.mockResolvedValue([mockCountry]);
    prismaService.models.Aeropuerto.all.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaisesService,
        PaisesRepository,
        {
          provide: PrismaService,
          useValue: prismaService,
        },
      ],
    }).compile();

    service = module.get<PaisesService>(PaisesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('listar', () => {
    it('should return all paises', async () => {
      const res = await service.listar();
      expect(prismaService.models.Pais.all).toHaveBeenCalled();
      expect(res).toEqual([{ ...mockCountry, continent: 'SA' }]);
    });
  });

  describe('buscarPorNombre', () => {
    it('should return pais by nombre', async () => {
      prismaService.models.Pais.first.mockResolvedValue(mockCountry);
      const res = await service.buscarPorNombre('Argentina');
      expect(prismaService.models.Pais.first).toHaveBeenCalled();
      expect(res).toEqual({ ...mockCountry, aeropuertos: [] });
    });

    it('lists the most connected aeropuertos first and caps them at 50', async () => {
      prismaService.models.Pais.first.mockResolvedValue(mockCountry);
      const filas = Array.from({ length: 60 }, (_, i) => ({
        id: `a${i}`,
        rutasOrigen: i,
        rutasDestino: 1,
      }));
      prismaService.models.Aeropuerto.all.mockResolvedValue(filas);
      const res = await service.buscarPorNombre('Argentina');
      expect(res.aeropuertos).toHaveLength(50);
      expect(res.aeropuertos[0]).toMatchObject({
        id: 'a59',
        cantidadRutas: 60,
      });
      expect(res.aeropuertos[49]).toMatchObject({
        id: 'a10',
        cantidadRutas: 11,
      });
    });

    it('should throw NotFoundException if pais not found', async () => {
      prismaService.models.Pais.first.mockResolvedValue(null);
      await expect(service.buscarPorNombre('Atlantis')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
