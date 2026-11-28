import { Test, TestingModule } from '@nestjs/testing';
import { RoutesController } from './routes.controller.js';
import { RoutesService } from './routes.service.js';
import { LecturaMapaService } from './lectura-mapa.service.js';

describe('RoutesController', () => {
  let controller: RoutesController;
  let routesService: { findDirect: jest.Mock };
  let lecturaMapa: { explorar: jest.Mock; globales: jest.Mock };

  const lectura = { periodo: '2026-08', aerolinea: null, rutas: [] };

  beforeEach(async () => {
    routesService = {
      findDirect: jest.fn().mockResolvedValue({
        origen: { iata: 'EZE' },
        destino: { iata: 'MIA' },
      }),
    };
    lecturaMapa = {
      explorar: jest.fn().mockResolvedValue(lectura),
      globales: jest.fn().mockResolvedValue(lectura),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [RoutesController],
      providers: [
        { provide: RoutesService, useValue: routesService },
        { provide: LecturaMapaService, useValue: lecturaMapa },
      ],
    }).compile();

    controller = module.get<RoutesController>(RoutesController);
  });

  it('delega la exploración del mapa en la lectura compuesta', async () => {
    const res = await controller.explore({ limit: 100, periodo: '2026-08' });
    expect(lecturaMapa.explorar).toHaveBeenCalledWith({
      limit: 100,
      periodo: '2026-08',
    });
    expect(res).toBe(lectura);
  });

  it('delega las conexiones globales en la lectura compuesta', async () => {
    const filtro = { mode: 'global' as const, limit: 50 };
    expect(await controller.global(filtro)).toBe(lectura);
    expect(lecturaMapa.globales).toHaveBeenCalledWith(filtro);
  });

  it('consulta los detalles de una ruta directa', async () => {
    const res = await controller.findDirect({
      origen: 'EZE',
      destino: 'MIA',
    });
    expect(routesService.findDirect).toHaveBeenCalledWith({
      origen: 'EZE',
      destino: 'MIA',
    });
    expect(res).toHaveProperty('origen');
  });
});
