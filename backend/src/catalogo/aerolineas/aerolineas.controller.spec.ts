import { Test, TestingModule } from '@nestjs/testing';
import { AerolineasController } from './aerolineas.controller.js';
import { AerolineasService } from './aerolineas.service.js';

describe('AerolineasController', () => {
  let controller: AerolineasController;
  let airlinesService: {
    listar: jest.Mock;
    buscarPorCodigo: jest.Mock;
  };

  const mockAirline = {
    id: 'aerolinea-uuid-1',
    nombre: 'Aerolineas Argentinas',
    iata: 'AR',
  };

  beforeEach(async () => {
    airlinesService = {
      listar: jest.fn().mockResolvedValue({
        datos: [mockAirline],
        total: 1,
        pagina: 1,
        limite: 10,
      }),
      buscarPorCodigo: jest.fn().mockResolvedValue(mockAirline),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AerolineasController],
      providers: [
        {
          provide: AerolineasService,
          useValue: airlinesService,
        },
      ],
    }).compile();

    controller = module.get<AerolineasController>(AerolineasController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should call findAll and return paginated data', async () => {
    const res = await controller.listar({ page: 1, limit: 10 });
    expect(airlinesService.listar).toHaveBeenCalledWith({
      page: 1,
      limit: 10,
    });
    expect(res.datos).toHaveLength(1);
  });

  it('should call findByCode and return specific aerolinea', async () => {
    const res = await controller.buscarPorCodigo({ codigo: 'AR' });
    expect(airlinesService.buscarPorCodigo).toHaveBeenCalledWith('AR');
    expect(res).toEqual(mockAirline);
  });
});
