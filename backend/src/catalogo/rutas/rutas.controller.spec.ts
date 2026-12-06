import { Test, TestingModule } from '@nestjs/testing';
import { RutasController } from './rutas.controller.js';
import { RutasService } from './rutas.service.js';
import { LecturaMapaService } from '../../operaciones/otp/lectura-mapa.service.js';

describe('RutasController', () => {
  let controller: RutasController;
  let routesService: { buscarDirecta: jest.Mock };
  let lecturaMapa: { explorar: jest.Mock; globales: jest.Mock };

  const lectura = { periodo: '2026-08', aerolinea: null, rutas: [] };

  beforeEach(async () => {
    routesService = {
      buscarDirecta: jest.fn().mockResolvedValue({
        origen: { iata: 'EZE' },
        destino: { iata: 'MIA' },
      }),
    };
    lecturaMapa = {
      explorar: jest.fn().mockResolvedValue(lectura),
      globales: jest.fn().mockResolvedValue(lectura),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [RutasController],
      providers: [
        { provide: RutasService, useValue: routesService },
        { provide: LecturaMapaService, useValue: lecturaMapa },
      ],
    }).compile();

    controller = module.get<RutasController>(RutasController);
  });

  it('delega la exploración del mapa en la lectura compuesta', async () => {
    const res = await controller.explorar({ limit: 100, periodo: '2026-08' });
    expect(lecturaMapa.explorar).toHaveBeenCalledWith({
      limit: 100,
      periodo: '2026-08',
    });
    expect(res).toBe(lectura);
  });

  it('delega las conexiones globales en la lectura compuesta', async () => {
    const filtro = { mode: 'global' as const, limit: 50 };
    expect(await controller.globales(filtro)).toBe(lectura);
    expect(lecturaMapa.globales).toHaveBeenCalledWith(filtro);
  });

  it('consulta los detalles de una ruta directa', async () => {
    const res = await controller.buscarDirecta({
      origen: 'EZE',
      destino: 'MIA',
    });
    expect(routesService.buscarDirecta).toHaveBeenCalledWith({
      origen: 'EZE',
      destino: 'MIA',
    });
    expect(res).toHaveProperty('origen');
  });
});
