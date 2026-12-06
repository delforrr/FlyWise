import { BadRequestException } from '@nestjs/common';
import { ServiciosOperacionesService } from './servicios-operaciones.service.js';
import type { ServicioOperacionesDto } from './dto/servicio-operaciones.dto.js';

describe('ServiciosOperacionesService.guardar: mes finalizado', () => {
  // 1 de diciembre a las 01:00 UTC: en Buenos Aires todavía es 30 de noviembre.
  const ahora = new Date('2026-12-01T01:00:00Z');
  const servicio = (periodo: string) =>
    ({
      nombre: 'BTS mensual',
      pausado: true,
      proveedor: 'BTS',
      periodo,
      expresionCron: '0 5 1 * *',
      zonaHoraria: 'America/Argentina/Buenos_Aires',
    }) as ServicioOperacionesDto;

  beforeEach(() => jest.useFakeTimers().setSystemTime(ahora));
  afterEach(() => jest.useRealTimers());

  it('rechaza el mes que sigue en curso en la zona horaria del servicio', async () => {
    // Las dependencias no se alcanzan: la validación falla antes de persistir.
    const service = new ServiciosOperacionesService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await expect(service.guardar(servicio('2026-11'))).rejects.toThrow(
      new BadRequestException('Seleccioná un mes finalizado'),
    );
  });
});
