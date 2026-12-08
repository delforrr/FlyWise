import { BadRequestException } from '@nestjs/common';
import { ServiciosOperacionesService } from './servicios-operaciones.service.js';

describe('ServiciosOperacionesService.ejecutar: mes de la carga', () => {
  // 1 de diciembre a las 01:00 UTC: en Buenos Aires todavía es 30 de noviembre.
  const ahora = new Date('2026-12-01T01:00:00Z');
  const fila = {
    id: 'bts',
    proveedor: 'BTS',
    pausado: false,
    actualizadoEn: 'revision',
    expresionCron: '',
    zonaHoraria: 'America/Argentina/Buenos_Aires',
    configuracion: { conexion: {} },
  };
  const admitir = jest.fn();
  const periodoProgramado = jest.fn().mockResolvedValue('2026-09');
  const service = new ServiciosOperacionesService(
    { buscarOperacion: () => Promise.resolve(fila) } as never,
    {} as never,
    { operaciones: () => ({ admitir, periodoProgramado }) } as never,
    {} as never,
  );
  const periodoAdmitido = () =>
    (admitir.mock.calls[0] as [{ periodo: string }])[0].periodo;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(ahora);
    admitir.mockReset();
  });
  afterEach(() => jest.useRealTimers());

  it('carga el mes elegido', async () => {
    await service.ejecutar('bts', 'admin', [], { periodo: '2026-08' });
    expect(periodoAdmitido()).toBe('2026-08');
  });

  it('sin elegir mes usa el que indica el proveedor', async () => {
    await service.ejecutar('bts', 'admin', []);
    expect(periodoAdmitido()).toBe('2026-09');
  });

  it('rechaza el mes que sigue en curso en la zona horaria del servicio', async () => {
    await expect(
      service.ejecutar('bts', 'admin', [], { periodo: '2026-11' }),
    ).rejects.toThrow(new BadRequestException('Seleccioná un mes finalizado'));
    expect(admitir).not.toHaveBeenCalled();
  });
});
