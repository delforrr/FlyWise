import { politicaFuentes } from './helpers/proveedores-etl.js';
import { catalogFile } from './helpers/catalog-file.js';
import {
  archivoCatalogo,
  configuracionOurAirports,
  importarCatalogoSintetico,
} from './helpers/catalogo-sintetico.js';
import {
  createDatabase,
  type Transaction,
} from '../src/infraestructura/postgres/db.js';
import { ImportacionCatalogoRepository } from '../src/proveedores/catalogos/infraestructura/importacion-catalogo.repository.js';
import { ImportacionCatalogoService } from '../src/proveedores/catalogos/importacion-catalogo.service.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { crearRutasService } from './helpers/rutas.js';
import { servicioFixture } from './helpers/esquema-fixture.js';

// Importa el catálogo sintético versionado; el rollback deja la base como estaba.
describe('Catálogo completo: OurAirports + OpenFlights (PostgreSQL)', () => {
  const db = createDatabase();
  afterAll(async () => {
    await db.close();
  });
  it('importa, explica descartes y reimporta sin duplicar ni pisar ediciones manuales', async () => {
    const rollback = new Error('rollback catalogue verification');
    try {
      await db.transaction(async (tx) => {
        const database = {
          orm: tx.orm,
          raw: tx.raw,
          toSql: tx.toSql.bind(tx),
          sql: tx.sql,
          query: tx.query.bind(tx),
          execute: tx.execute.bind(tx),
          transaction: async <T>(work: (inner: Transaction) => Promise<T>) =>
            work(tx),
        };
        const prisma = {
          models: tx.orm.public,
          db: database,
        } as unknown as PrismaService;
        const service = new ImportacionCatalogoService(
          new ImportacionCatalogoRepository(prisma),
          politicaFuentes,
        );
        const job = await tx.orm.public.Ejecucion.create({
          servicioId: await servicioFixture(tx, 'rutas'),
          estado: 'running',
          iniciadoEn: '2026-01-01 00:00:00',
        });
        const resultados = await importarCatalogoSintetico(service, job.id);
        expect(resultados.paises).toMatchObject({ total: 3, processed: 3 });
        expect(resultados.aeropuertos).toMatchObject({
          total: 7,
          processed: 5,
          discarded: 2,
        });
        expect(resultados.aerolineas).toMatchObject({
          total: 4,
          processed: 3,
          discarded: 1,
        });
        expect(resultados.rutas).toMatchObject({
          total: 7,
          processed: 4,
          discarded: 3,
        });
        const ejecucion = await tx.orm.public.Ejecucion.firstOrThrow({
          id: job.id,
        });
        expect(ejecucion.filasTotales).toBe(
          ejecucion.filasProcesadas + ejecucion.filasDescartadas,
        );
        const motivos = (
          await tx.orm.public.MuestraDescartada.where({
            ejecucionId: job.id,
          }).all()
        ).map((m) => m.motivo);
        expect(motivos).toEqual(
          expect.arrayContaining([
            'endpoints: ausentes, ambiguos o iguales',
            'tipo: instalación sin aeropuerto operativo',
          ]),
        );

        // Los aeropuertos traen su país normalizado y las aerolíneas lo vinculan por nombre.
        const ezeiza = await tx.orm.public.Aeropuerto.include('pais', (p) =>
          p.select('codigoIso'),
        ).firstOrThrow({ iata: 'EZE' });
        expect(ezeiza.pais?.codigoIso).toBe('AR');
        const argentinas = await tx.orm.public.Aerolinea.include('pais', (p) =>
          p.select('codigoIso'),
        ).firstOrThrow({ iata: 'AR' });
        expect(argentinas.pais?.codigoIso).toBe('AR');
        expect(
          (await tx.orm.public.Aerolinea.firstOrThrow({ icao: 'HIS' })).paisId,
        ).toBeNull();

        // Reimportar no duplica ofertas y respeta protecciones y archivos.
        const antes = await tx.orm.public.OfertaRuta.aggregate((a) => ({
          count: a.count(),
        }));
        // Se protege la oferta de Aerolíneas Argentinas: la de American (MIA-JFK) debe
        // seguir directa para la exploración del final. Elegirla por id (UUID
        // aleatorio) hacía fallar la prueba cuando tocaba MIA-JFK.
        const protegida = await tx.orm.public.OfertaRuta.firstOrThrow({
          codigoAerolinea: 'AR',
        });
        await tx.orm.public.OfertaRuta.where({ id: protegida.id }).update({
          escalas: 9,
          protegidoManualmente: true,
        });
        await tx.orm.public.Aeropuerto.where({ id: ezeiza.id }).update({
          nombre: 'Edición manual conservada',
          protegidoManualmente: true,
        });
        await tx.orm.public.Aerolinea.where({ id: argentinas.id }).update({
          archivadoEn: '2026-10-30 00:00:00',
        });
        await expect(
          service.importar('rutas', catalogFile(archivoCatalogo('routes.dat'))),
        ).resolves.toMatchObject({ processed: 4, inserted: 0, discarded: 3 });
        await service.importar(
          'aeropuertos',
          catalogFile(archivoCatalogo('airports.csv')),
          undefined,
          { configuration: configuracionOurAirports('airports.csv') },
        );
        await service.importar(
          'aerolineas',
          catalogFile(archivoCatalogo('airlines.dat')),
        );
        const despues = await tx.orm.public.OfertaRuta.aggregate((a) => ({
          count: a.count(),
        }));
        expect(despues.count).toBe(antes.count);
        expect(
          await tx.orm.public.OfertaRuta.first({ id: protegida.id }),
        ).toMatchObject({ escalas: 9, protegidoManualmente: true });
        expect(
          await tx.orm.public.Aeropuerto.first({ id: ezeiza.id }),
        ).toMatchObject({ nombre: 'Edición manual conservada' });
        expect(
          (await tx.orm.public.Aerolinea.firstOrThrow({ id: argentinas.id }))
            .archivadoEn,
        ).not.toBeNull();

        // Aerolíneas Argentinas quedó archivada: se explora un tramo de American.
        const [miami, jfk] = await Promise.all(
          ['MIA', 'JFK'].map((iata) =>
            tx.orm.public.Aeropuerto.firstOrThrow({ iata }),
          ),
        );
        const arcos = await crearRutasService(prisma).explorar({
          origenId: miami.id,
          destinoId: jfk.id,
          limit: 10,
        });
        expect(arcos.length).toBeGreaterThan(0);
        expect(
          arcos.every(
            (r) => r.origen.id === miami.id && r.destino.id === jfk.id,
          ),
        ).toBe(true);
        expect(arcos[0]).toMatchObject({ aerolinea: { iata: 'AA' } });
        expect(arcos[0]?.distanciaKm).toBeGreaterThan(1500);
        throw rollback;
      });
      throw new Error('Expected catalogue verification to rollback');
    } catch (error) {
      if (error !== rollback) throw error;
    }
  });
});
