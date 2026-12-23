import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { RegistroCalentadores } from '../../infraestructura/cache/calentamiento-cache.js';
import { LecturaMapaService } from '../../operaciones/otp/lectura-mapa.service.js';
import { OtpService } from '../../operaciones/otp/otp.service.js';
import { CalentadorLecturasMapa } from './calentador-lecturas-mapa.js';

describe('CalentadorLecturasMapa', () => {
  const globales = jest.fn((dto: { limit: number }) =>
    Promise.resolve({ rutas: new Array(dto.limit).fill(0) }),
  );
  const opcionesMapa = jest.fn(() =>
    Promise.resolve({ periodos: ['2026-01'], aerolineas: [{}, {}] }),
  );
  const resumen = jest.fn(() =>
    Promise.resolve({ periodo: '2026-01', otp15: 80, rutasConMetrica: 7 }),
  );
  const registro = new RegistroCalentadores();
  const calentador = new CalentadorLecturasMapa(
    { globales } as unknown as LecturaMapaService,
    { opcionesMapa, resumen } as unknown as OtpService,
    registro,
  );

  it('registra el top 10/20/50/100 global, las opciones del mapa y el resumen', () => {
    calentador.onModuleInit();
    expect(registro.todas().map((l) => l.nombre)).toEqual([
      'rutas-globales-top-10',
      'rutas-globales-top-20',
      'rutas-globales-top-50',
      'rutas-globales-top-100',
      'mapa-opciones',
      'metricas-resumen',
    ]);
  });

  it('calienta globales sin filtros por la lectura cacheada y cuenta las filas', async () => {
    const top20 = registro
      .todas()
      .find((l) => l.nombre === 'rutas-globales-top-20');
    expect(await top20?.calentar()).toEqual({ filas: 20 });
    expect(globales).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'global', limit: 20 }),
    );
    const opciones = registro.todas().find((l) => l.nombre === 'mapa-opciones');
    expect(await opciones?.calentar()).toEqual({ filas: 3 });
  });

  it('calienta el resumen de la portada', async () => {
    const lectura = registro
      .todas()
      .find((l) => l.nombre === 'metricas-resumen');
    expect(await lectura?.calentar()).toEqual({ filas: 7 });
  });

  // Armado por Nest y no con `new`: el registro es opcional, así que un token mal
  // resuelto no falla al arrancar, solo deja la caché sin nada que calentar.
  it('se registra en el registro que inyecta Nest', async () => {
    const modulo = await Test.createTestingModule({
      providers: [
        CalentadorLecturasMapa,
        RegistroCalentadores,
        { provide: LecturaMapaService, useValue: { globales } },
        { provide: OtpService, useValue: { opcionesMapa, resumen } },
      ],
    }).compile();
    await modulo.init();
    expect(modulo.get(RegistroCalentadores).todas()).toHaveLength(6);
    await modulo.close();
  });
});
