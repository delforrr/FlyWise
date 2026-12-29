import { getQueueToken } from '@nestjs/bullmq';
import { ValidationPipe, type ExecutionContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Queue } from 'bullmq';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { Readable } from 'node:stream';
import request from 'supertest';
import { ubicacionAeropuerto } from '../src/catalogo/aeropuertos/ubicacion.js';
import { FiltroExcepcionesHttp } from '../src/common/filtros/http-exception.filter.js';
import { JwtAuthGuard } from '../src/common/seguridad/jwt-auth.guard.js';
import { proveedoresEjecuciones } from '../src/ingesta/ejecuciones/ejecuciones.module.js';
import { SERVICIO_ANAC_BRASIL_ID } from '../src/ingesta/servicios/servicios.constants.js';
import { createDatabase } from '../src/infraestructura/postgres/db.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { proveedoresContextoRuta } from '../src/operaciones/otp/otp.module.js';
import { OtpRepository } from '../src/operaciones/otp/infraestructura/otp.repository.js';
import { OtpService } from '../src/operaciones/otp/otp.service.js';
import { VuelosRepository } from '../src/operaciones/vuelos/infraestructura/vuelos.repository.js';
import { VuelosService } from '../src/operaciones/vuelos/vuelos.service.js';
import { AnacBrasilController } from '../src/proveedores/anac-brasil/anac-brasil.controller.js';
import { proveedoresAnacBrasil } from '../src/proveedores/anac-brasil/anac-brasil.module.js';
import { AnacBrasilService } from '../src/proveedores/anac-brasil/anac-brasil.service.js';
import { ProcesarVra } from '../src/proveedores/anac-brasil/procesar-vra.service.js';
import { RecuperacionAnacBrasil } from '../src/proveedores/anac-brasil/recuperacion-anac-brasil.service.js';
import { crearAeropuertoFixture } from './helpers/esquema-fixture.js';

const ENCABEZADO =
  '﻿Atualizado em: 2026-07-28\n"ICAO Empresa Aérea";"Número Voo";"Código Autorização (DI)";"Código Tipo Linha";"ICAO Aeródromo Origem";"ICAO Aeródromo Destino";"Partida Prevista";"Partida Real";"Chegada Prevista";"Chegada Real";"Situação Voo";"Código Justificativa"';

const fila = (campos: string[]) => campos.map((c) => `"${c}"`).join(';');
const dia = (d: number) => `2026-06-${String(d).padStart(2, '0')}`;

/** Un vuelo por día de junio con demoras 10, 20, 30 y 0 minutos, más los casos de descarte. */
function csvJunio(dias = 30) {
  const filas = Array.from({ length: dias }, (_, i) => {
    const d = i + 1;
    const llegada = `${dia(d)} 12:${String((d % 4) * 10).padStart(2, '0')}:00`;
    return fila([
      'ZXV',
      '0100',
      '0',
      'N',
      'SBZX',
      'SBZY',
      `${dia(d)} 10:00:00`,
      `${dia(d)} 10:05:00`,
      `${dia(d)} 12:00:00`,
      llegada,
      'REALIZADO',
      'N/A',
    ]);
  });
  if (dias === 30)
    filas.push(
      fila([
        'ZXV',
        '0101',
        '0',
        'N',
        'SBZX',
        'SBZY',
        `${dia(15)} 18:00:00`,
        'null',
        `${dia(15)} 20:00:00`,
        'null',
        'CANCELADO',
        'XN',
      ]),
      // Repetido, empresa fuera del catálogo y vuelo de carga: tres descartes.
      fila([
        'ZXV',
        '100',
        '0',
        'N',
        'SBZX',
        'SBZY',
        `${dia(1)} 10:00:00`,
        'null',
        `${dia(1)} 12:00:00`,
        'null',
        'REALIZADO',
        'N/A',
      ]),
      fila([
        'ZXW',
        '0200',
        '0',
        'N',
        'SBZX',
        'SBZY',
        `${dia(2)} 10:00:00`,
        'null',
        `${dia(2)} 12:00:00`,
        'null',
        'REALIZADO',
        'N/A',
      ]),
      fila([
        'ZXV',
        '0300',
        '0',
        'C',
        'SBZX',
        'SBZY',
        `${dia(3)} 10:00:00`,
        'null',
        `${dia(3)} 12:00:00`,
        'null',
        'REALIZADO',
        'N/A',
      ]),
    );
  return `${ENCABEZADO}\n${filas.join('\n')}\n`;
}

describe('ANAC Brasil (VRA) por HTTP y jobs', () => {
  const db = createDatabase();
  afterAll(() => db.close());

  it('valida el mes, carga y publica junio, cuenta descartes y rechaza un mes incompleto', async () => {
    const rollback = new Error('rollback ANAC Brasil');
    const connection = {
      host: process.env.REDIS_HOST ?? 'localhost',
      port: Number(process.env.REDIS_PORT ?? 6379),
    };
    const queue = new Queue(`anac-brasil-test-${randomUUID()}`, { connection });
    try {
      await db.transaction(async (tx) => {
        const savepoint = async <T>(work: (inner: typeof tx) => Promise<T>) => {
          await tx.execute(
            tx.raw.sql`SAVEPOINT anac_brasil_test`.affectedCount().build(),
          );
          try {
            return await work(tx);
          } catch (error) {
            await tx.execute(
              tx.raw.sql`ROLLBACK TO SAVEPOINT anac_brasil_test`
                .affectedCount()
                .build(),
            );
            throw error;
          } finally {
            await tx.execute(
              tx.raw.sql`RELEASE SAVEPOINT anac_brasil_test`
                .affectedCount()
                .build(),
            );
          }
        };
        const module = await Test.createTestingModule({
          controllers: [AnacBrasilController],
          providers: [
            ...proveedoresAnacBrasil,
            ...proveedoresEjecuciones,
            VuelosService,
            VuelosRepository,
            OtpService,
            OtpRepository,
            ...proveedoresContextoRuta,
            { provide: getQueueToken('anac-brasil-queue'), useValue: queue },
            {
              provide: PrismaService,
              useValue: {
                models: tx.orm.public,
                db: {
                  orm: tx.orm,
                  sql: tx.sql,
                  raw: tx.raw,
                  query: tx.query.bind(tx),
                  execute: tx.execute.bind(tx),
                  transaction: savepoint,
                },
              },
            },
          ],
        })
          .overrideGuard(JwtAuthGuard)
          .useValue({
            canActivate(context: ExecutionContext) {
              context
                .switchToHttp()
                .getRequest<{ user: { rol: string } }>().user = {
                rol: 'ADMIN',
              };
              return true;
            },
          })
          .compile();
        const app = module.createNestApplication();
        app.useGlobalPipes(
          new ValidationPipe({
            transform: true,
            whitelist: true,
            forbidNonWhitelisted: true,
          }),
        );
        app.useGlobalFilters(new FiltroExcepcionesHttp());
        await app.init();
        const api = request(app.getHttpServer() as Server);
        try {
          await api
            .post('/administracion/anac-brasil/ejecutar')
            .send({})
            .expect(400);
          await api
            .post('/administracion/anac-brasil/ejecutar')
            .send({ periodo: '2019-12' })
            .expect(400);
          await api
            .post('/administracion/anac-brasil/ejecutar')
            .send({ periodo: '2099-01' })
            .expect(400);
          await api
            .get('/administracion/anac-brasil/ejecuciones/no-uuid/descartes')
            .expect(400);

          const [origen, destino] = await Promise.all(
            ['SBZX', 'SBZY'].map((icao) =>
              crearAeropuertoFixture(tx, {
                icao,
                nombre: icao,
                nombrePais: 'Brasil',
                latitud: 0,
                longitud: 0,
                ubicacion: ubicacionAeropuerto(0, 0),
              }),
            ),
          );
          const aerolinea = await tx.orm.public.Aerolinea.create({
            nombre: 'Prueba VRA',
            icao: 'ZXV',
            activa: true,
          });
          // Una homónima archivada no vuelve ambiguo el código.
          await tx.orm.public.Aerolinea.create({
            nombre: 'Archivada',
            icao: 'ZXV',
            archivadoEn: '2026-01-01 00:00:00',
          });

          const servicio = module.get(AnacBrasilService);
          const procesar = module.get(ProcesarVra);
          const { ejecucionId } = await servicio.ejecutar('2026-06');
          expect(await queue.getJob(ejecucionId)).toBeDefined();
          await expect(
            procesar.procesar(
              ejecucionId,
              '2026-06',
              Readable.from([csvJunio()]),
            ),
          ).resolves.toEqual({
            procesadas: 31,
            insertadas: 31,
            descartadas: 3,
          });
          expect(
            await tx.orm.public.Ejecucion.select('estado').first({
              id: ejecucionId,
            }),
          ).toEqual({ estado: 'ready' });
          expect(
            await tx.orm.public.PreparacionAnacBrasil.where({
              ejecucionId,
            }).all(),
          ).toEqual([]);

          // El barrido de recuperación publica la lista y calcula la métrica en la misma transacción.
          await module.get(RecuperacionAnacBrasil).recuperar();
          expect(
            await tx.orm.public.Ejecucion.select('estado').first({
              id: ejecucionId,
            }),
          ).toEqual({ estado: 'completed' });
          const metrica = await tx.orm.public.MetricaRuta.where({
            origenId: origen.id,
            destinoId: destino.id,
            aerolineaId: aerolinea.id,
            periodo: '2026-06-01',
          }).first();
          expect(metrica).toMatchObject({
            ejecucionId,
            vuelosTotales: 31,
            vuelosCancelados: 1,
            vuelosPuntuales: 15,
          });

          const cargas = (
            await api.get('/administracion/anac-brasil/cargas').expect(200)
          ).body as unknown[];
          expect(cargas[0]).toMatchObject({
            id: ejecucionId,
            estado: 'completed',
            vigente: true,
            filasDescartadas: 3,
          });
          expect(
            (await api.get('/administracion/anac-brasil/estado').expect(200))
              .body,
          ).toMatchObject({ ultimoPeriodo: '2026-06' });
          const descartes = (
            await api
              .get(
                `/administracion/anac-brasil/ejecuciones/${ejecucionId}/descartes`,
              )
              .expect(200)
          ).body as { motivo: string }[];
          expect(descartes.map((d) => d.motivo).sort()).toEqual([
            'Línea de carga o no regular',
            'Sin entidad en el catálogo para la empresa ZXW',
            'Vuelo del VRA repetido',
          ]);
          const tramos = (
            await api
              .get('/administracion/anac-brasil/puntualidad')
              .query({ periodo: '2026-06' })
              .expect(200)
          ).body as { total: number };
          expect(tramos.total).toBe(1);

          // Reprocesar una ejecución terminada no duplica vuelos.
          await procesar.procesar(
            ejecucionId,
            '2026-06',
            Readable.from([csvJunio()]),
          );
          expect(
            await tx.orm.public.Vuelo.where({ ejecucionId }).aggregate((v) => ({
              n: v.count(),
            })),
          ).toEqual({ n: 31 });

          // Recargar el mes vacía lo que la carga anterior publicó y la nueva ya no trae:
          // el mapa lo ignora y vuelve al mes anterior con datos.
          const sobrante = {
            origenId: destino.id,
            destinoId: origen.id,
            aerolineaId: aerolinea.id,
            periodo: '2026-06-01',
          };
          await tx.orm.public.MetricaRuta.create({
            ...sobrante,
            ejecucionId,
            vuelosTotales: 58,
            vuelosCancelados: 58,
            fuentes: ['ANAC_BRASIL'],
            actualizadoEn: '2026-07-01 00:00:00',
          });
          const recarga = await servicio.ejecutar('2026-06');
          await procesar.procesar(
            recarga.ejecucionId,
            '2026-06',
            Readable.from([csvJunio()]),
          );
          await module.get(RecuperacionAnacBrasil).recuperar();
          expect(
            await tx.orm.public.MetricaRuta.where(sobrante).first(),
          ).toMatchObject({ vuelosTotales: 0, vuelosCancelados: 0 });
          expect(
            await tx.orm.public.MetricaRuta.where({
              ...sobrante,
              origenId: origen.id,
              destinoId: destino.id,
            }).first(),
          ).toMatchObject({
            ejecucionId: recarga.ejecucionId,
            vuelosTotales: 31,
          });

          // Un archivo truncado (un solo día) falla sin dejar vuelos ni preparadas.
          const incompleta = await tx.orm.public.Ejecucion.create({
            servicioId: SERVICIO_ANAC_BRASIL_ID,
            periodo: '2026-06',
            estado: 'pending',
          });
          await expect(
            procesar.procesar(
              incompleta.id,
              '2026-06',
              Readable.from([csvJunio(1)]),
            ),
          ).rejects.toThrow('Mes incompleto');
          expect(
            await tx.orm.public.Ejecucion.select('estado').first({
              id: incompleta.id,
            }),
          ).toEqual({ estado: 'failed' });
          expect(
            await tx.orm.public.Vuelo.where({
              ejecucionId: incompleta.id,
            }).all(),
          ).toEqual([]);
          expect(
            await tx.orm.public.PreparacionAnacBrasil.where({
              ejecucionId: incompleta.id,
            }).all(),
          ).toEqual([]);
        } finally {
          await app.close();
        }
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    } finally {
      await queue.obliterate({ force: true });
      await queue.close();
    }
  });
});
