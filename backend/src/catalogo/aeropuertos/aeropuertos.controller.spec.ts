import { Test, TestingModule } from '@nestjs/testing';
import { AeropuertosController } from './aeropuertos.controller.js';
import { AeropuertosService } from './aeropuertos.service.js';

describe('AeropuertosController', () => {
  let controller: AeropuertosController;
  let airportsService: {
    buscar: jest.Mock;
    cercanos: jest.Mock;
    buscarPorCodigo: jest.Mock;
  };

  const mockAirport = {
    id: 'airport-uuid-1',
    nombre: 'Ministro Pistarini',
    iata: 'EZE',
  };

  beforeEach(async () => {
    airportsService = {
      buscar: jest.fn().mockResolvedValue([mockAirport]),
      cercanos: jest
        .fn()
        .mockResolvedValue([{ ...mockAirport, distanciaKm: 12 }]),
      buscarPorCodigo: jest.fn().mockResolvedValue(mockAirport),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AeropuertosController],
      providers: [
        {
          provide: AeropuertosService,
          useValue: airportsService,
        },
      ],
    }).compile();

    controller = module.get<AeropuertosController>(AeropuertosController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('buscar', () => {
    it('should delegate search to service', async () => {
      const res = await controller.buscar({ q: 'EZE', limit: 5 });
      expect(airportsService.buscar).toHaveBeenCalledWith({
        q: 'EZE',
        limit: 5,
      });
      expect(res).toEqual([mockAirport]);
    });
  });

  describe('cercanos', () => {
    it('should delegate findNearby to service', async () => {
      const dto = { lat: -34.82, lng: -58.53, radiusKm: 100 };
      const res = await controller.cercanos(dto);
      expect(airportsService.cercanos).toHaveBeenCalledWith(dto);
      expect(res).toHaveLength(1);
    });
  });

  describe('buscarPorCodigo', () => {
    it('should delegate findByCode to service', async () => {
      const res = await controller.buscarPorCodigo({ codigo: 'EZE' });
      expect(airportsService.buscarPorCodigo).toHaveBeenCalledWith('EZE');
      expect(res).toEqual(mockAirport);
    });
  });
});
