import { Test, TestingModule } from '@nestjs/testing';
import { PaisesController } from './paises.controller.js';
import { PaisesService } from './paises.service.js';

describe('PaisesController', () => {
  let controller: PaisesController;
  let countriesService: {
    listar: jest.Mock;
    buscarPorNombre: jest.Mock;
  };

  const mockCountry = {
    id: 'pais-uuid-1',
    nombre: 'Argentina',
    codigoIso: 'AR',
  };

  beforeEach(async () => {
    countriesService = {
      listar: jest.fn().mockResolvedValue([mockCountry]),
      buscarPorNombre: jest.fn().mockResolvedValue(mockCountry),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [PaisesController],
      providers: [
        {
          provide: PaisesService,
          useValue: countriesService,
        },
      ],
    }).compile();

    controller = module.get<PaisesController>(PaisesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should call findAll and return list of paises', async () => {
    const res = await controller.listar();
    expect(countriesService.listar).toHaveBeenCalled();
    expect(res).toEqual([mockCountry]);
  });

  it('should call findByName and return specific pais', async () => {
    const res = await controller.buscarPorNombre({ nombre: 'Argentina' });
    expect(countriesService.buscarPorNombre).toHaveBeenCalledWith('Argentina');
    expect(res).toEqual(mockCountry);
  });
});
