import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import { createDatabase } from '../src/infraestructura/postgres/db.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { ubicacionAeropuerto } from '../src/catalogo/aeropuertos/ubicacion.js';
import { OtpController } from '../src/operaciones/otp/otp.controller.js';
import { proveedoresContextoRuta } from '../src/operaciones/otp/otp.module.js';
import { OtpRepository } from '../src/operaciones/otp/infraestructura/otp.repository.js';
import { OtpService } from '../src/operaciones/otp/otp.service.js';
import { RutasController } from '../src/catalogo/rutas/rutas.controller.js';
import { proveedoresRutas } from '../src/catalogo/rutas/proveedores-rutas.js';
import { LecturaMapaService } from '../src/operaciones/otp/lectura-mapa.service.js';
import { crearOfertaFixture } from './helpers/oferta-fixture.js';
import {
  crearAeropuertoFixture,
  servicioFixture,
} from './helpers/esquema-fixture.js';

describe('Lectura pública del mapa por HTTP', () => {
  const db = createDatabase();
  afterAll(() => db.close());
  afterEach(() => jest.restoreAllMocks());

  it('devuelve período, muestra y nivel por ruta dirigida sin confundir cero con ausencia', async () => {
    // UTC is already in November while Buenos Aires is still in October.
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2099-11-01T02:59:59Z'));
    const rollback = new Error('rollback mapa');
    let app: INestApplication | undefined;
    try {
      await db.transaction(async (tx) => {
        const [origen, destino, sinDatos] = await Promise.all(
          ['Origen mapa', 'Destino mapa', 'Sin datos mapa'].map((nombre) =>
            crearAeropuertoFixture(tx, {
              nombre,
              nombrePais: 'Argentina',
              latitud: 0,
              longitud: 0,
              ubicacion: ubicacionAeropuerto(0, 0),
            }),
          ),
        );
        const [operador, otro] = await Promise.all(
          [
            { nombre: 'Operador mapa', iata: 'ID' },
            { nombre: 'Otro operador mapa' },
          ].map((datos) => tx.orm.public.Aerolinea.create(datos)),
        );
        const ida = { origenId: origen.id, destinoId: destino.id };
        const vuelta = { origenId: destino.id, destinoId: origen.id };
        const ausente = { origenId: origen.id, destinoId: sinDatos.id };
        for (const par of [ida, vuelta, ausente])
          await crearOfertaFixture(tx, {
            ...par,
            codigoAerolinea: par === vuelta ? 'VU' : 'ID',
          });
        const periodo = '2099-08-01';
        // La ejecución leyó el tramo solo en parte: el mapa no lo aclara.
        const parcial = await tx.orm.public.Ejecucion.create({
          servicioId: await servicioFixture(tx, 'OAG'),
          estado: 'ready',
          resultado: {
            tramos: [
              {
                ...ida,
                estado: 'parcial',
                filas: 4,
                filasEsperadas: 10,
                hasta: '2099-08-12',
              },
            ],
          },
        });
        await tx.orm.public.MetricaRuta.create({
          ...ida,
          periodo,
          ejecucionId: parcial.id,
          aerolineaId: operador.id,
          vuelosTotales: 11,
          vuelosCancelados: 1,
          vuelosPuntuales: 9,
          fuentes: ['BTS'],
          actualizadoEn: '2099-09-01 12:00:00',
          pendiente: true,
        });
        await tx.orm.public.MetricaRuta.create({
          ...ida,
          periodo,
          aerolineaId: otro.id,
          vuelosTotales: 2,
          vuelosPuntuales: 0,
          fuentes: ['Administrativa'],
          actualizadoEn: '2099-09-01 14:00:00',
        });
        await tx.orm.public.MetricaRuta.create({
          ...vuelta,
          periodo,
          aerolineaId: otro.id,
          vuelosTotales: 1,
          vuelosCancelados: 1,
          fuentes: ['Administrativa'],
          actualizadoEn: '2099-09-01 15:00:00',
        });
        await tx.orm.public.MetricaRuta.create({
          ...ida,
          periodo: '2099-09-01',
          vuelosTotales: 0,
          aerolineaId: otro.id,
          pendiente: true,
        });
        await tx.orm.public.MetricaRuta.create({
          ...ausente,
          periodo,
          aerolineaId: otro.id,
          vuelosTotales: 0,
          pendiente: true,
        });
        const module = await Test.createTestingModule({
          controllers: [OtpController, RutasController],
          providers: [
            OtpService,
            OtpRepository,
            ...proveedoresContextoRuta,
            ...proveedoresRutas,
            LecturaMapaService,
            {
              provide: PrismaService,
              useValue: {
                models: tx.orm.public,
                db: {
                  sql: tx.sql,
                  raw: tx.raw,
                  orm: tx.orm,
                  toSql: tx.toSql.bind(tx),
                  query: tx.query.bind(tx),
                },
              },
            },
          ],
        }).compile();
        app = module.createNestApplication();
        app.useGlobalPipes(
          new ValidationPipe({
            transform: true,
            whitelist: true,
            forbidNonWhitelisted: true,
          }),
        );
        await app.init();
        const api = request(app.getHttpServer() as Server);
        const explorar = (consulta: Record<string, string>) =>
          api
            .get('/rutas/explorar')
            .query({ origenId: origen.id, ...consulta });
        const porPar = (body: unknown) => {
          const { rutas } = body as {
            rutas: {
              origen: { id: string };
              destino: { id: string };
              aerolineas: unknown[];
              puntualidad: Record<string, unknown>;
            }[];
          };
          return (par: typeof ida) =>
            rutas.find(
              (r) =>
                r.origen.id === par.origenId && r.destino.id === par.destinoId,
            );
        };
        const combinadas = await explorar({ periodo: '2099-08' }).expect(200);
        expect(combinadas.body).toMatchObject({
          periodo: '2099-08',
          aerolinea: null,
        });
        expect(JSON.stringify(combinadas.body)).not.toContain('pendiente');
        const combinada = porPar(combinadas.body);
        expect(combinada(ida)).toMatchObject({
          // La aerolínea con IATA expone sus propios indicadores (1 de 11 cancelado).
          aerolineas: [
            {
              iata: 'ID',
              puntualidad: {
                otp15: 90,
                nivel: 'ALTA',
                tasaCancelacion: expect.closeTo(100 / 11, 5) as number,
                demoraPromedioMin: 0,
              },
            },
          ],
          // Combinadas: 1 de 13 cancelado y 9 puntuales de 12 elegibles.
          puntualidad: {
            periodo: '2099-08',
            aerolinea: null,
            resultado: {
              otp15: 75,
              nivel: 'MEDIA',
              tasaCancelacion: expect.closeTo(100 / 13, 5) as number,
              demoraPromedioMin: 0,
            },
          },
        });
        expect(combinada(vuelta)?.puntualidad).toEqual({
          periodo: '2099-08',
          aerolinea: null,
          resultado: {
            otp15: null,
            nivel: 'SIN_OTP',
            tasaCancelacion: 100,
            demoraPromedioMin: null,
          },
        });
        expect(combinada(ausente)?.puntualidad).toEqual({
          periodo: '2099-08',
          aerolinea: null,
          resultado: {
            otp15: null,
            nivel: 'SIN_DATOS',
            tasaCancelacion: null,
            demoraPromedioMin: null,
          },
        });
        const filtradas = await explorar({
          periodo: '2099-08',
          aerolineaId: otro.id,
        }).expect(200);
        expect(filtradas.body).toMatchObject({
          aerolinea: { id: otro.id, nombre: 'Otro operador mapa' },
        });
        expect(porPar(filtradas.body)(ida)?.puntualidad).toMatchObject({
          aerolinea: { id: otro.id, nombre: 'Otro operador mapa' },
          resultado: {
            otp15: 0,
            nivel: 'BAJA',
            tasaCancelacion: 0,
            demoraPromedioMin: 0,
          },
        });
        const rutas = await api
          .get('/metricas/rutas')
          .query({ periodo: '2099-08', ...ausente })
          .expect(200);
        expect(rutas.body).toMatchObject({ datos: [], total: 0 });
        await explorar({ aerolineaId: origen.id }).expect(400);
        const opciones = await api.get('/metricas/mapa/opciones').expect(200);
        expect(opciones.body).toMatchObject({
          periodoInicial: '2099-08',
          periodos: [
            '2099-09',
            '2099-08',
            '2099-07',
            '2099-06',
            '2099-05',
            '2099-04',
            '2099-03',
            '2099-02',
            '2099-01',
            '2098-12',
            '2098-11',
            '2098-10',
          ],
          // 2099-09 solo tiene una métrica sin vuelos: no cuenta como publicado.
          publicados: ['2099-08'],
          aerolineas: expect.arrayContaining([
            expect.objectContaining({
              id: operador.id,
              nombre: 'Operador mapa',
            }),
          ]),
        });
        // Resumen público: 9 puntuales de 12 elegibles, dos pares y dos aerolíneas.
        const resumen = await api.get('/metricas/resumen').expect(200);
        expect(resumen.body).toEqual({
          periodo: '2099-08',
          otp15: 75,
          nivel: 'MEDIA',
          rutasConMetrica: 2,
          aerolineasConMetrica: 2,
        });
        await explorar({}).expect(200, combinadas.body);
        await explorar({ periodo: '' }).expect(200, combinadas.body);
        for (const explicito of ['2099-09', '2098-10']) {
          const vacio = await explorar({ periodo: explicito }).expect(200);
          expect(vacio.body).toMatchObject({ periodo: explicito });
          // Sin datos ese mes, la ruta muestra los de uno cercano anterior y lo declara.
          expect(porPar(vacio.body)(ida)?.puntualidad).toMatchObject(
            explicito > '2099'
              ? {
                  periodo: explicito,
                  datosDe: '2099-08',
                  resultado: { otp15: 75, nivel: 'MEDIA' },
                }
              : {
                  periodo: explicito,
                  resultado: { otp15: null, nivel: 'SIN_DATOS' },
                },
          );
        }
        // Una fecha futura se lleva al mismo mes del último año publicado (2099-08).
        const porFecha = await explorar({ fecha: '2130-08-20' }).expect(200);
        expect(porFecha.body).toMatchObject({ periodo: '2099-08' });
        expect(porPar(porFecha.body)(ida)?.puntualidad.resultado).toMatchObject(
          {
            otp15: 75,
          },
        );
        // Un mes sin datos publicados no inventa período.
        const sinMes = await explorar({ fecha: '2130-03-20' }).expect(200);
        expect(sinMes.body).toMatchObject({ periodo: null });
        await explorar({ fecha: '2130-08-20', periodo: '2099-08' }).expect(400);
        // Riesgo = 100 − OTP-15: la ida (75 %) tiene 25 %; la vuelta no tiene elegibles.
        const idsDe = (body: unknown) =>
          (body as { rutas: { id: string }[] }).rutas.map(({ id }) => id);
        const conRiesgo = await explorar({ riesgoMaximo: '25' }).expect(200);
        expect(idsDe(conRiesgo.body)).toEqual([
          `${ida.origenId}/${ida.destinoId}/0`,
        ]);
        const estricto = await explorar({ riesgoMaximo: '24' }).expect(200);
        expect(idsDe(estricto.body)).toEqual([]);
        expect(estricto.body).toMatchObject({ periodo: '2099-08' });
        const globales = await api
          .get('/rutas/globales')
          .query({ limit: '100', riesgoMaximo: '25' })
          .expect(200);
        expect(idsDe(globales.body)).toContain(
          `${ida.origenId}/${ida.destinoId}/0`,
        );
        expect(idsDe(globales.body)).not.toContain(
          `${ausente.origenId}/${ausente.destinoId}/0`,
        );
        const globalesEstricto = await api
          .get('/rutas/globales')
          .query({ limit: '100', riesgoMaximo: '0' })
          .expect(200);
        expect(idsDe(globalesEstricto.body)).not.toContain(
          `${ida.origenId}/${ida.destinoId}/0`,
        );
        await explorar({ riesgoMaximo: '101' }).expect(400);
        await explorar({ riesgoMaximo: 'alto' }).expect(400);
        await explorar({ fecha: '2130-02-30' }).expect(400);
        for (const fueraDeVentana of ['2099-10', '2098-09'])
          await explorar({ periodo: fueraDeVentana }).expect(400);
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    } finally {
      await app?.close();
    }
  }, 60000);
});
