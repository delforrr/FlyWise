import { BadRequestException } from '@nestjs/common';
import { OtpService } from './otp.service.js';
import { OtpRepository } from './infraestructura/otp.repository.js';
import { periodosCerradosMapa } from '../dominio/periodos.js';
import type { PrismaService } from '../../infraestructura/postgres/prisma.service.js';

const metrica = (origenId: string, destinoId: string, otp15: number) => ({
  origenId,
  destinoId,
  periodo: '',
  aerolineaId: null,
  otp15,
  tasaCancelacion: 5,
  demoraPromedioMin: 8,
  vuelosTotales: 10,
  vuelosElegiblesOtp: 10,
  fuentes: ['BTS'],
  actualizadoEn: '2026-09-01',
});

function servicio(aerolinea: { id: string; nombre: string } | null = null) {
  const first = jest.fn().mockResolvedValue(aerolinea);
  const prisma = {
    models: {
      Aerolinea: { where: () => ({ select: () => ({ first }) }) },
    },
  } as unknown as PrismaService;
  const repository = new OtpRepository(prisma);
  const publicados = jest
    .spyOn(repository, 'periodosPublicados')
    .mockResolvedValue([]);
  const service = new OtpService(repository);
  // Por defecto cada par tiene datos del mes pedido.
  const porMes = jest
    .spyOn(repository, 'paresPorMesDeDatos')
    .mockImplementation((periodo, pares) =>
      Promise.resolve(new Map([[periodo, pares]])),
    );
  // La lectura por aerolínea consulta la tabla directamente; aquí se controla su resultado.
  const porAerolinea = jest
    .spyOn(repository, 'puntualidadPorAerolinea')
    .mockResolvedValue(
      new Map([
        [
          'a/b',
          new Map([
            [
              'AR',
              {
                otp15: 70,
                nivel: 'MEDIA' as const,
                tasaCancelacion: 2,
                demoraPromedioMin: 11,
              },
            ],
          ]),
        ],
      ]),
    );
  const consultar = jest
    .spyOn(service, 'consultar')
    .mockImplementation((_consulta, lote = []) =>
      Promise.resolve({
        datos: lote.map(({ origenId, destinoId }) =>
          metrica(origenId, destinoId, 90),
        ),
        total: lote.length,
        pagina: 1,
        limite: 100,
      } as unknown as Awaited<ReturnType<OtpService['consultar']>>),
    );
  return { service, consultar, porAerolinea, publicados, porMes };
}

describe('OtpService.leerPuntualidad', () => {
  const [ultimo, , anterior] = periodosCerradosMapa();

  it('consulta los pares en lotes de cien y clasifica cada ruta', async () => {
    const { service, consultar } = servicio();
    const pares = Array.from({ length: 101 }, (_, i) => ({
      origenId: `o${i}`,
      destinoId: `d${i}`,
    }));
    const lectura = await service.leerPuntualidad({ periodo: ultimo }, pares);
    expect(consultar).toHaveBeenCalledTimes(2);
    expect(consultar.mock.calls.map(([, lote]) => lote?.length)).toEqual([
      100, 1,
    ]);
    expect(lectura.de(pares[100]).resultado).toEqual({
      otp15: 90,
      nivel: 'ALTA',
      tasaCancelacion: 5,
      demoraPromedioMin: 8,
    });
    expect(lectura.de({ origenId: 'x', destinoId: 'y' }).resultado.nivel).toBe(
      'SIN_DATOS',
    );
  });

  it('entrega el OTP individual de cada aerolínea del par', async () => {
    const { service } = servicio();
    const lectura = await service.leerPuntualidad({ periodo: ultimo }, [
      { origenId: 'a', destinoId: 'b' },
    ]);
    expect(
      lectura.deAerolineas({ origenId: 'a', destinoId: 'b' }).get('AR'),
    ).toEqual({
      otp15: 70,
      nivel: 'MEDIA',
      tasaCancelacion: 2,
      demoraPromedioMin: 11,
    });
    expect(lectura.deAerolineas({ origenId: 'x', destinoId: 'y' }).size).toBe(
      0,
    );
  });

  it('usa el mes anterior con datos y lo declara', async () => {
    const { service, consultar, porMes } = servicio();
    const par = { origenId: 'a', destinoId: 'b' };
    porMes.mockResolvedValue(new Map([[anterior, [par]]]));
    const lectura = await service.leerPuntualidad({ periodo: ultimo }, [par]);

    expect(consultar.mock.calls[0][0].periodo).toBe(anterior);
    expect(lectura.de(par)).toMatchObject({
      periodo: ultimo,
      datosDe: anterior,
    });
  });

  it('conserva un mes explícito de la ventana sin sustituirlo', async () => {
    const { service, consultar } = servicio();
    const lectura = await service.leerPuntualidad({ periodo: anterior }, [
      { origenId: 'a', destinoId: 'b' },
    ]);
    expect(lectura.periodo).toBe(anterior);
    expect(consultar.mock.calls[0]?.[0].periodo).toBe(anterior);
  });

  it('resuelve la fecha de viaje al mismo mes del último año publicado', async () => {
    const { service, consultar, publicados } = servicio();
    const mes = ultimo.slice(5, 7);
    publicados.mockResolvedValue([ultimo, anterior]);
    const lectura = await service.leerPuntualidad({ fecha: `2031-${mes}-10` }, [
      { origenId: 'a', destinoId: 'b' },
    ]);
    expect(lectura.periodo).toBe(ultimo);
    expect(consultar.mock.calls[0]?.[0].periodo).toBe(ultimo);
  });

  it('sin datos publicados para el mes de la fecha, no hay período', async () => {
    const { service } = servicio();
    const lectura = await service.leerPuntualidad({ fecha: '2031-07-10' }, [
      { origenId: 'a', destinoId: 'b' },
    ]);
    expect(lectura.periodo).toBeNull();
  });

  it('rechaza un mes fuera de la ventana y una aerolínea inexistente', async () => {
    await expect(
      servicio().service.leerPuntualidad({ periodo: '2000-01' }, []),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      servicio(null).service.leerPuntualidad(
        { periodo: ultimo, aerolineaId: 'inexistente' },
        [],
      ),
    ).rejects.toThrow('La aerolínea no existe');
  });

  it('nombra la aerolínea filtrada en la lectura', async () => {
    const operador = { id: 'ar', nombre: 'Operador' };
    const lectura = await servicio(operador).service.leerPuntualidad(
      { periodo: ultimo, aerolineaId: 'ar' },
      [{ origenId: 'a', destinoId: 'b' }],
    );
    expect(lectura.aerolinea).toEqual(operador);
    expect(lectura.de({ origenId: 'a', destinoId: 'b' }).aerolinea).toEqual(
      operador,
    );
  });
});
