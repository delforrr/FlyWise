import { Test, TestingModule } from '@nestjs/testing';
import { AirlinesController } from './airlines.controller.js';
import { AirlinesService } from './airlines.service.js';

describe('AirlinesController', () => {
  let controller: AirlinesController;
  let airlinesService: {
    findAll: jest.Mock;
    findByCode: jest.Mock;
  };

  const mockAirline = {
    id: 'aerolinea-uuid-1',
    nombre: 'Aerolineas Argentinas',
    iata: 'AR',
  };

  beforeEach(async () => {
    airlinesService = {
      findAll: jest.fn().mockResolvedValue({
        datos: [mockAirline],
        total: 1,
        pagina: 1,
        limite: 10,
      }),
      findByCode: jest.fn().mockResolvedValue(mockAirline),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AirlinesController],
      providers: [
        {
          provide: AirlinesService,
          useValue: airlinesService,
        },
      ],
    }).compile();

    controller = module.get<AirlinesController>(AirlinesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should call findAll and return paginated data', async () => {
    const res = await controller.findAll({ page: 1, limit: 10 });
    expect(airlinesService.findAll).toHaveBeenCalledWith({
      page: 1,
      limit: 10,
    });
    expect(res.datos).toHaveLength(1);
  });

  it('should call findByCode and return specific aerolinea', async () => {
    const res = await controller.findByCode('AR');
    expect(airlinesService.findByCode).toHaveBeenCalledWith('AR');
    expect(res).toEqual(mockAirline);
  });
});
