import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import { createDatabase } from '../src/infraestructura/postgres/db.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { RedisService } from '../src/infraestructura/redis/redis.service.js';
import { ubicacionAeropuerto } from '../src/catalogo/aeropuertos/ubicacion.js';
import { URL_AVISOS_CANADA } from '../src/proveedores/turismo/adaptador/avisos-canada.js';
import { DestinosController } from '../src/proveedores/turismo/destinos.controller.js';
import { DestinosRepository } from '../src/proveedores/turismo/destinos.repository.js';
import { DestinosService } from '../src/proveedores/turismo/destinos.service.js';
import { crearAeropuertoFixture } from './helpers/esquema-fixture.js';

describe('Información del destino por HTTP', () => {
  const db = createDatabase();
  afterAll(() => db.close());

  it('resuelve el aeropuerto por IATA y combina guía y aviso de su país', async () => {
    const rollback = new Error('rollback destinos');
    let app: INestApplication | undefined;
    try {
      await db.transaction(async (tx) => {
        const pais = await tx.orm.public.Pais.create({
          nombre: 'País destino',
          codigoIso: 'QZ',
        });
        const aeropuerto = (iata: string, archivadoEn: string | null = null) =>
          crearAeropuertoFixture(tx, {
            nombre: `Aeropuerto ${iata}`,
            ciudad: 'Ciudad destino',
            iata,
            paisId: pais.id,
            latitud: 0,
            longitud: 0,
            ubicacion: ubicacionAeropuerto(0, 0),
            archivadoEn,
          });
        await aeropuerto('QZA');
        await aeropuerto('QZB', '2099-01-01 00:00:00');

        const pedidos: string[] = [];
        const module = await Test.createTestingModule({
          controllers: [DestinosController],
          providers: [
            DestinosService,
            DestinosRepository,
            // Sin caché compartida: cada prueba arranca vacía.
            {
              provide: RedisService,
              useValue: {
                get: () => Promise.resolve(null),
                set: () => Promise.resolve(),
              },
            },
            {
              provide: PrismaService,
              useValue: {
                models: tx.orm.public,
                db: {
                  sql: tx.sql,
                  raw: tx.raw,
                  orm: tx.orm,
                  query: tx.query.bind(tx),
                },
              },
            },
          ],
        }).compile();
        module.get(DestinosService).pedir = (url) => {
          pedidos.push(url);
          return Promise.resolve(
            url === URL_AVISOS_CANADA
              ? {
                  data: {
                    QZ: {
                      'country-iso': 'QZ',
                      'country-eng': 'Destination country',
                      'advisory-state': 2,
                      eng: { 'url-slug': 'destination' },
                    },
                  },
                }
              : {
                  parse: {
                    title: 'Ciudad destino',
                    wikitext: '== Hacer ==\n* {{hacer|nombre=Caminar}}',
                  },
                },
          );
        };
        app = module.createNestApplication();
        app.useGlobalPipes(
          new ValidationPipe({ transform: true, whitelist: true }),
        );
        await app.init();
        const api = request(app.getHttpServer() as Server);

        const { body } = await api.get('/destinos/qza').expect(200);
        expect(body).toMatchObject({
          aeropuerto: {
            iata: 'QZA',
            ciudad: 'Ciudad destino',
            pais: 'País destino',
          },
          aviso: { nivel: 2, resumen: 'Evitar los viajes no esenciales' },
          guia: { titulo: 'Ciudad destino', hacer: [{ nombre: 'Caminar' }] },
          errores: [],
        });
        expect(new URL(pedidos[1]).searchParams.get('page')).toBe(
          'Ciudad destino (País destino)',
        );

        await api.get('/destinos/QZB').expect(404);
        await api.get('/destinos/QZAA').expect(400);
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    } finally {
      await app?.close();
    }
  });
});
