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

describe('ServiciosOperacionesService.listar: espera de cuota', () => {
  const fila = (id: string, proveedor: string) => ({
    id,
    proveedor,
    pausado: false,
    expresionCron: '',
    zonaHoraria: 'UTC',
    configuracion: { conexion: {} },
  });

  it('informa hasta cuándo espera cada servicio, consultando una vez por proveedor', async () => {
    const esperaCuotaHasta = jest
      .fn()
      .mockResolvedValue('2026-12-13T21:27:00.000Z');
    const service = new ServiciosOperacionesService(
      {
        listarOperaciones: () =>
          Promise.resolve([
            fila('oag', 'OAG'),
            fila('oag-2', 'OAG'),
            fila('bts', 'BTS'),
          ]),
      } as never,
      {} as never,
      {
        buscarOperaciones: (proveedor: string) =>
          proveedor === 'OAG' ? { esperaCuotaHasta } : {},
      } as never,
      {} as never,
    );

    const servicios = await service.listar();

    expect(servicios.map((s) => [s.id, s.esperaCuotaHasta])).toEqual([
      ['oag', '2026-12-13T21:27:00.000Z'],
      ['oag-2', '2026-12-13T21:27:00.000Z'],
      ['bts', null],
    ]);
    expect(esperaCuotaHasta).toHaveBeenCalledTimes(1);
  });
});

describe('ServiciosOperacionesService.guardar: servicios de sistema', () => {
  const sistema = (proveedor: string) => ({
    id: proveedor,
    proveedor,
    esSistema: true,
    pausado: false,
    expresionCron: '',
    zonaHoraria: 'UTC',
    configuracion: { conexion: {} },
  });
  const armar = (proveedor: string) => {
    const actualizarOperacion = jest.fn((_id: string, datos: object) =>
      Promise.resolve({ ...sistema(proveedor), ...datos }),
    );
    const service = new ServiciosOperacionesService(
      {
        buscarOperacion: () => Promise.resolve(sistema(proveedor)),
        actualizarOperacion,
      } as never,
      {} as never,
      { operaciones: () => ({ validar: jest.fn() }) } as never,
      { sincronizar: jest.fn() } as never,
    );
    return { service, actualizarOperacion };
  };
  const dto = (proveedor: string) =>
    ({
      nombre: 'Servicio',
      pausado: false,
      proveedor,
      periodo: '',
      expresionCron: '0 1 7 * *',
      zonaHoraria: 'UTC',
    }) as never;

  it('permite programar el servicio de sistema de BTS sin cambiar su proveedor', async () => {
    const { service, actualizarOperacion } = armar('BTS');
    await service.guardar(dto('BTS'), 'BTS');
    expect(actualizarOperacion).toHaveBeenCalled();
  });

  it('rechaza cambiar el proveedor de un servicio de sistema', async () => {
    const { service } = armar('BTS');
    await expect(service.guardar(dto('OAG'), 'BTS')).rejects.toThrow(
      'El servicio BTS del sistema conserva su proveedor',
    );
  });
});
