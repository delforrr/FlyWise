import { ubicacionAeropuerto } from '../src/catalogo/aeropuertos/ubicacion.js';
import { crearOfertaFixture } from './helpers/oferta-fixture.js';
import { randomUUID } from 'node:crypto';
import { createDatabase } from '../src/infraestructura/postgres/db.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { crearRutasService } from './helpers/rutas.js';
import { crearAeropuertoFixture } from './helpers/esquema-fixture.js';

describe('Global connections (PostgreSQL)', () => {
  const db = createDatabase();
  afterAll(async () => {
    await db.close();
  });

  it('filters before ranking unique pairs and keeps operadores and return directions without persisting fixtures', async () => {
    const rollback = new Error('rollback global map fixtures');
    try {
      await db.transaction(async (tx) => {
        const service = crearRutasService({
          models: tx.orm.public,
          db: {
            raw: tx.raw,
            sql: tx.sql,
            orm: tx.orm,
            toSql: tx.toSql.bind(tx),
            query: tx.query.bind(tx),
          },
        } as unknown as PrismaService);
        const tag = randomUUID();
        const ar = await tx.orm.public.Pais.create({
          nombre: `test-ar-${tag}`,
          codigoIso: 'AR',
        });
        const es = await tx.orm.public.Pais.create({
          nombre: `test-es-${tag}`,
          codigoIso: 'ES',
        });
        const unknown = await tx.orm.public.Pais.create({
          nombre: `test-unknown-${tag}`,
          codigoIso: 'XX',
        });
        async function airport(paisId: string, iata: string) {
          return crearAeropuertoFixture(tx, {
            paisId,
            nombrePais: 'test',
            nombre: `${iata}-${tag}`,
            iata,
            latitud: 10,
            longitud: 20,
            ubicacion: ubicacionAeropuerto(10, 20),
          });
        }
        const origen = await airport(ar.id, 'AAA');
        const internal = await airport(ar.id, 'AAB');
        const unclassified = await airport(unknown.id, 'AAC');
        const destinations: Awaited<ReturnType<typeof airport>>[] = [];
        for (let i = 0; i < 17; i++)
          destinations.push(
            await airport(es.id, `BA${String.fromCharCode(65 + i)}`),
          );
        for (const destino of destinations.slice(0, 15)) {
          for (const codigoAerolinea of ['T1', 'T2']) {
            await crearOfertaFixture(tx, {
              origenId: origen.id,
              destinoId: destino.id,
              codigoAerolinea,
            });
          }
        }
        await crearOfertaFixture(tx, {
          origenId: destinations[0].id,
          destinoId: origen.id,
          codigoAerolinea: 'RT',
        });
        // This pair has only a return; it must not qualify for Argentina → Spain.
        await crearOfertaFixture(tx, {
          origenId: destinations[15].id,
          destinoId: origen.id,
          codigoAerolinea: 'RT',
        });
        await crearOfertaFixture(tx, {
          origenId: origen.id,
          destinoId: destinations[16].id,
          escalas: 1,
        });
        await crearOfertaFixture(tx, {
          origenId: origen.id,
          destinoId: internal.id,
        });
        await crearOfertaFixture(tx, {
          origenId: unclassified.id,
          destinoId: destinations[0].id,
        });

        const filter = {
          mode: 'paises' as const,
          limit: 10,
          paisOrigenId: ar.id,
          paisDestinoId: es.id,
        };
        const top = await service.globales(filter);
        expect(top).toHaveLength(10);
        expect(new Set(top.map((c) => c.id)).size).toBe(10);
        expect(
          top.every((c) => c.ida.length === 2 && c.origenId === origen.id),
        ).toBe(true);
        expect(top[0].destinoId).toBe(destinations[0].id);
        const empatados = top.slice(1).map((c) => c.destinoId);
        // Empatadas en aerolíneas y conexiones, deciden los códigos.
        expect(empatados).toEqual(
          destinations.slice(1, 10).map(({ id }) => id),
        );
        expect((await service.globales(filter)).map((c) => c.id)).toEqual(
          top.map((c) => c.id),
        );

        const all = await service.globales({ ...filter, limit: 100 });
        expect(all).toHaveLength(15);
        expect(
          all.find((c) => c.destinoId === destinations[0].id)?.vuelta,
        ).toHaveLength(1);
        expect(
          all.some(
            (c) =>
              c.destinoId === destinations[15].id ||
              c.destinoId === destinations[16].id,
          ),
        ).toBe(false);
        expect(
          await service.globales({
            ...filter,
            paisOrigenId: es.id,
            paisDestinoId: ar.id,
            limit: 100,
          }),
        ).toHaveLength(2);

        const domestic = await service.globales({
          mode: 'domestic',
          limit: 10,
          paisOrigenId: ar.id,
        });
        expect(domestic).toHaveLength(1);
        expect(domestic[0].origenId).toBe(origen.id);
        expect(
          await service.globales({
            mode: 'domestic',
            limit: 10,
            paisOrigenId: unknown.id,
          }),
        ).toEqual([]);
        const continental = await service.globales({
          mode: 'continents',
          limit: 100,
          continenteOrigen: 'SA',
          continenteDestino: 'EU',
        });
        expect(
          continental.filter((c) => c.origenId === origen.id),
        ).toHaveLength(15);
        expect(continental.some((c) => c.origenId === unclassified.id)).toBe(
          false,
        );
        const global = await service.globales({ mode: 'global', limit: 50 });
        expect(await service.globales({ mode: 'global', limit: 3 })).toEqual(
          global.slice(0, 3),
        );
        const directed = await service.explorar({
          origenId: origen.id,
          destinoId: destinations[0].id,
          incluirRegreso: true,
        });
        expect(directed).toHaveLength(3);
        expect(directed.filter((r) => r.origen.id === origen.id)).toHaveLength(
          2,
        );
        const outbound = await service.explorar({
          origenId: origen.id,
          destinoId: destinations[0].id,
          limit: 1,
        });
        // El límite cuenta enlaces: el único elegido conserva sus dos operadores.
        expect(outbound).toHaveLength(2);
        for (const oferta of outbound) {
          expect(oferta.origen.id).toBe(origen.id);
          expect(oferta.destino.id).toBe(destinations[0].id);
        }
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    }
  }, 30000);
});
