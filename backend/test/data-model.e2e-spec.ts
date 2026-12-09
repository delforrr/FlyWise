import { ubicacionAeropuerto } from '../src/catalogo/aeropuertos/ubicacion.js';
import { crearOfertaFixture } from './helpers/oferta-fixture.js';
import { AerolineasRepository } from '../src/catalogo/aerolineas/aerolineas.repository.js';
import { AerolineasService } from '../src/catalogo/aerolineas/aerolineas.service.js';
import { UsuariosRepository } from '../src/acceso/usuarios/usuarios.repository.js';
import { UsuariosService } from '../src/acceso/usuarios/usuarios.service.js';
import 'dotenv/config';
import {
  createDatabase,
  type Transaction,
} from '../src/infraestructura/postgres/db.js';
import { randomUUID } from 'node:crypto';
import type { PipelineConfiguration } from '../src/ingesta/aplicacion/configuracion-proceso.js';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { proveedoresRutas } from '../src/catalogo/rutas/proveedores-rutas.js';
import { RutasService } from '../src/catalogo/rutas/rutas.service.js';
import {
  crearAeropuertoFixture,
  paisFixture,
  servicioFixture,
} from './helpers/esquema-fixture.js';
const configuration: PipelineConfiguration = {
  conexion: {
    tipoFuente: 'http_stream',
    urlEndpoint: 'https://example.test/vuelos.csv',
    metodoHttp: 'GET',
    formatoDatos: 'csv',
    headers: [{ key: 'Authorization', referenciaCredencial: 'BTS_API_TOKEN' }],
  },
  mapeoEsquema: [
    { columnaOrigen: 'ORIGIN', campoDestino: 'origenId', required: true },
  ],
  configuracionProgramacion: {
    expresionCron: '',
    tamanoLote: 2000,
    tiempoLimiteSegundos: 60,
    maximoReintentos: 3,
  },
};
describe('Data model (PostgreSQL integration)', () => {
  const prisma = createDatabase();
  const rollback = new Error('rollback test fixtures');
  // Los servicios que abren su propia transacción reutilizan la del fixture para poder revertirla.
  function comoBase(tx: Transaction) {
    return new Proxy(tx, {
      get(objetivo, clave) {
        if (clave === 'transaction')
          return <T>(work: (inner: Transaction) => Promise<T>) =>
            work(objetivo);
        const valor: unknown = Reflect.get(objetivo, clave);
        return typeof valor === 'function'
          ? ((valor as (...args: unknown[]) => unknown).bind(
              objetivo,
            ) as unknown)
          : valor;
      },
    });
  }

  async function services(tx: Transaction) {
    return Test.createTestingModule({
      providers: [
        ...proveedoresRutas,
        AerolineasService,
        AerolineasRepository,
        UsuariosService,
        UsuariosRepository,
        {
          provide: PrismaService,
          useValue: { models: tx.orm.public, db: comoBase(tx) },
        },
      ],
    }).compile();
  }

  async function isolated(work: (tx: Transaction) => Promise<void>) {
    try {
      await prisma.transaction(async (tx) => {
        await work(tx);
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    }
  }
  async function rejected(
    tx: Transaction,
    work: () => Promise<unknown>,
    message: RegExp,
  ) {
    await tx.execute(
      tx.raw.sql`SAVEPOINT invalid_write`.affectedCount().build(),
    );
    await expect(work()).rejects.toThrow(message);
    await tx.execute(
      tx.raw.sql`ROLLBACK TO SAVEPOINT invalid_write`.affectedCount().build(),
    );
    await tx.execute(
      tx.raw.sql`RELEASE SAVEPOINT invalid_write`.affectedCount().build(),
    );
  }
  afterAll(async () => {
    await prisma.close();
  });
  it('queries route codes through aeropuertos and computes uncached distances in PostGIS', async () => {
    await isolated(async (tx) => {
      const origen = await crearAeropuertoFixture(tx, {
        nombre: 'EZE fixture',
        nombrePais: 'Argentina',
        iata: 'QZA',
        latitud: -34.8222,
        longitud: -58.5358,
        ubicacion: ubicacionAeropuerto(-34.8222, -58.5358),
      });
      const destino = await crearAeropuertoFixture(tx, {
        nombre: 'MIA fixture',
        nombrePais: 'United States',
        iata: 'QZB',
        latitud: 25.7959,
        longitud: -80.2906,
        ubicacion: ubicacionAeropuerto(25.7959, -80.2906),
      });
      await crearOfertaFixture(tx, {
        origenId: origen.id,
        destinoId: destino.id,
      });
      const module = await Test.createTestingModule({
        providers: [
          ...proveedoresRutas,
          {
            provide: PrismaService,
            useValue: { models: tx.orm.public, db: tx },
          },
        ],
      }).compile();
      try {
        const route = await module
          .get(RutasService)
          .buscarDirecta({ origen: 'qza', destino: 'qzb' });
        expect(route.origen.iata).toBe('QZA');
        expect(route.distanciaKm).toBeGreaterThan(7000);
        expect(route.distanciaKm).toBeLessThan(7200);
        expect(route).not.toHaveProperty('distanciaNm');
      } finally {
        await module.close();
      }
    });
  });
  it('archives pipelines without losing execution configuration, samples or eventos', async () => {
    await isolated(async (tx) => {
      const user = await tx.orm.public.Usuario.create({
        correo: `${randomUUID()}@example.test`,
        hashContrasena: 'fixture',
      });
      expect(user.rol).toBe('OPERATOR');
      const proceso = await tx.orm.public.Servicio.create({
        nombre: `BTS ${randomUUID()}`,
        slug: `bts-${randomUUID()}`,
        proveedor: 'BTS',
        entidadDestino: 'otp_metrics',
        configuracion: {
          conexion: { ...configuration.conexion },
          mapeoEsquema: [...configuration.mapeoEsquema],
        },
      });
      const job = await tx.orm.public.Ejecucion.create({
        servicioId: proceso.id,
        estado: 'pending',
        solicitanteId: user.id,
        instantaneaConfiguracion: configuration,
        uriFuente: 's3://flywise/vuelos.csv',
        checksumFuente: 'a'.repeat(64),
      });
      await tx.orm.public.MuestraDescartada.create({
        ejecucionId: job.id,
        numeroFila: 2,
        campo: 'origenId',
        motivo: 'Unknown airport',
        muestraOriginal: 'UNKNOWN',
      });
      await tx.orm.public.EventoEjecucion.create({
        ejecucionId: job.id,
        nivel: 'warn',
        mensaje: 'Discarded row 2',
      });
      await tx.orm.public.Servicio.where({ id: proceso.id }).update({
        archivadoEn: new Date()
          .toISOString()
          .replace('T', ' ')
          .replace('Z', ''),
      });
      const saved = await tx.orm.public.Ejecucion.include('muestrasDescartadas')
        .include('eventos')
        .firstOrThrow({ id: job.id });
      expect(saved.instantaneaConfiguracion).toEqual(configuration);
      expect(saved.muestrasDescartadas).toHaveLength(1);
      expect(saved.eventos).toHaveLength(1);
      await rejected(
        tx,
        () => tx.orm.public.Servicio.where({ id: proceso.id }).delete(),
        /foreign key/i,
      );
      await rejected(
        tx,
        () => tx.orm.public.Ejecucion.where({ id: job.id }).delete(),
        /foreign key/i,
      );
      await tx.orm.public.Usuario.where({ id: user.id }).delete();
      expect(
        (await tx.orm.public.Ejecucion.firstOrThrow({ id: job.id }))
          .solicitanteId,
      ).toBeNull();
    });
  });
  it('un disparo omitido exige su ejecución bloqueante y la clave de disparo es única', async () => {
    await isolated(async (tx) => {
      const servicioId = await servicioFixture(tx, 'BTS');
      const bloqueante = await tx.orm.public.Ejecucion.create({
        servicioId,
        estado: 'running',
        iniciadoEn: '2026-01-01 00:00:00',
      });
      await rejected(
        tx,
        () => tx.orm.public.Ejecucion.create({ servicioId, estado: 'omitted' }),
        /ck_ejecuciones_omitida_check/,
      );
      await rejected(
        tx,
        () =>
          tx.orm.public.Ejecucion.create({
            servicioId,
            estado: 'pending',
            ejecucionBloqueanteId: bloqueante.id,
          }),
        /ck_ejecuciones_omitida_check/,
      );
      const omitida = {
        servicioId,
        estado: 'omitted' as const,
        claveDisparo: `disparo-${randomUUID()}`,
        ejecucionBloqueanteId: bloqueante.id,
      };
      await tx.orm.public.Ejecucion.create(omitida);
      await rejected(
        tx,
        () => tx.orm.public.Ejecucion.create(omitida),
        /unique constraint/i,
      );
    });
  });
  it('una publicación por servicio y período, también sin período', async () => {
    await isolated(async (tx) => {
      const servicioId = await servicioFixture(tx, 'EUROCONTROL:network');
      const ejecucion = await tx.orm.public.Ejecucion.create({
        servicioId,
        estado: 'pending',
      });
      const publicacion = { servicioId, ejecucionId: ejecucion.id };
      await tx.orm.public.Publicacion.create({ ...publicacion, periodo: null });
      await rejected(
        tx,
        () =>
          tx.orm.public.Publicacion.create({ ...publicacion, periodo: null }),
        /publicaciones_servicio_periodo_key/,
      );
      await tx.orm.public.Publicacion.create({
        ...publicacion,
        periodo: '2026-01',
      });
      await rejected(
        tx,
        () =>
          tx.orm.public.Publicacion.create({
            ...publicacion,
            periodo: '2026-01',
          }),
        /publicaciones_servicio_periodo_key/,
      );
    });
  });
  it('bounds discarded samples and accepts legacy ejecuciones without inferred provenance', async () => {
    await isolated(async (tx) => {
      const job = await tx.orm.public.Ejecucion.create({
        servicioId: await servicioFixture(tx, 'aerolineas'),
        estado: 'pending',
      });
      expect(job.instantaneaConfiguracion).toBeNull();
      const sample = {
        ejecucionId: job.id,
        numeroFila: 1,
        motivo: 'Invalid row',
        muestraOriginal: 'x',
      };
      await rejected(
        tx,
        () =>
          tx.orm.public.MuestraDescartada.create({
            ...sample,
            numeroFila: 0,
          }),
        /ck_muestras_descartadas_fila_check/,
      );
      await rejected(
        tx,
        () =>
          tx.orm.public.MuestraDescartada.create({
            ...sample,
            muestraOriginal: 'x'.repeat(4097),
          }),
        /too long|length/i,
      );
      await rejected(
        tx,
        async () =>
          tx.orm.public.Ejecucion.create({
            servicioId: await servicioFixture(tx, 'BTS'),
            estado: 'pending',
            checksumFuente: 'invalid',
          }),
        /ck_ejecuciones_checksum_check/,
      );
    });
  });
  it('keeps WGS 84 locations synchronized and rejects invalid coordenadas', async () => {
    await isolated(async (tx) => {
      const airport = await crearAeropuertoFixture(tx, {
        nombre: 'EZE',
        nombrePais: 'Argentina',
        latitud: -34.8222,
        longitud: -58.5358,
        ubicacion: ubicacionAeropuerto(-34.8222, -58.5358),
      });
      await tx.orm.public.Aeropuerto.where({ id: airport.id }).update({
        longitud: -58,
        ubicacion: ubicacionAeropuerto(airport.latitud, -58),
      });
      const [ubicacion] = await tx.query(
        tx.raw.sql`
        SELECT ST_SRID(ubicacion::geometry) AS srid, ST_X(ubicacion::geometry) AS lng,
          ST_DWithin(ubicacion, ST_SetSRID(ST_MakePoint(-58, -34.8222), 4326)::geography, 1) AS nearby
        FROM aeropuertos WHERE id = ${airport.id}
      `
          .returnsRow({
            srid: 'pg/float8@1',
            lng: 'pg/float8@1',
            nearby: 'pg/bool@1',
          })
          .build(),
      );
      expect(ubicacion).toEqual({ srid: 4326, lng: -58, nearby: true });
      await rejected(
        tx,
        () =>
          tx.orm.public.Aeropuerto.where({ id: airport.id }).update({
            latitud: 91,
          }),
        /ck_aeropuertos_coordenadas_check/,
      );
    });
  });
  it('preserves flight history, fuente identity and monthly aggregation semantics', async () => {
    await isolated(async (tx) => {
      const origen = await crearAeropuertoFixture(tx, {
        nombre: 'Origin',
        nombrePais: 'Test',
        latitud: 0,
        longitud: 0,
        ubicacion: ubicacionAeropuerto(0, 0),
      });
      const destino = await crearAeropuertoFixture(tx, {
        nombre: 'Destination',
        nombrePais: 'Test',
        latitud: 1,
        longitud: 1,
        ubicacion: ubicacionAeropuerto(1, 1),
      });
      const aerolinea = await tx.orm.public.Aerolinea.create({
        nombre: 'Operator',
      });
      const ejecucion = await tx.orm.public.Ejecucion.create({
        servicioId: await servicioFixture(tx, 'BTS'),
        estado: 'running',
        iniciadoEn: '2026-01-01 00:00:00',
      });
      const tuple = {
        origenId: origen.id,
        destinoId: destino.id,
        aerolineaId: aerolinea.id,
      };
      const flight = {
        ...tuple,
        ejecucionId: ejecucion.id,
        fechaVuelo: '2026-09-01',
        numeroVuelo: '001',
      };
      await tx.orm.public.Vuelo.createAndCount([
        {
          ...flight,
          idRegistroFuente: 'early',
          estado: 'ARRIVED',
          demoraLlegadaMinutos: -10,
        },
        {
          ...flight,
          idRegistroFuente: 'boundary',
          estado: 'ARRIVED',
          demoraLlegadaMinutos: 15,
        },
        {
          ...flight,
          idRegistroFuente: 'late',
          estado: 'ARRIVED',
          demoraLlegadaMinutos: 16,
        },
        { ...flight, idRegistroFuente: 'cancelled', estado: 'CANCELLED' },
        { ...flight, idRegistroFuente: 'diverted', estado: 'DIVERTED' },
      ]);
      await rejected(
        tx,
        () =>
          tx.orm.public.Vuelo.create({
            ...flight,
            idRegistroFuente: 'early',
            estado: 'ARRIVED',
            demoraLlegadaMinutos: 0,
          }),
        /unique constraint/i,
      );
      await rejected(
        tx,
        () => tx.orm.public.Aeropuerto.where({ id: origen.id }).delete(),
        /foreign key/i,
      );
      const sinEvidencia = await tx.orm.public.Vuelo.create({
        ...flight,
        idRegistroFuente: 'unknown',
        estado: 'ARRIVED',
      });
      expect(sinEvidencia.demoraLlegadaMinutos).toBeNull();
      await rejected(
        tx,
        () => tx.orm.public.Ejecucion.where({ id: ejecucion.id }).delete(),
        /foreign key/i,
      );
      const [result] = await tx.query(
        tx.raw.sql`
        SELECT (100.0 * count(*) FILTER (WHERE estado = 'ARRIVED' AND demora_llegada_minutos <= 15)
          / NULLIF(count(*) FILTER (WHERE estado = 'DIVERTED' OR demora_llegada_minutos IS NOT NULL), 0))::float8 AS otp,
          avg(demora_llegada_minutos)::float8 AS mean FROM vuelos WHERE origen_id = ${origen.id}
      `
          .returnsRow({
            otp: 'pg/float8@1',
            mean: 'pg/float8@1',
          })
          .build(),
      );
      expect(result.otp).toBe(50);
      expect(result.mean).toBe(7);
      const metric = await tx.orm.public.MetricaRuta.create({
        ejecucionId: ejecucion.id,
        ...tuple,
        periodo: '2026-09-01',
        vuelosTotales: 5,
        vuelosCancelados: 1,
        vuelosDesviados: 1,
        vuelosPuntuales: 2,
        demoraLlegadaTotalMinutos: 21n,
      });
      await rejected(
        tx,
        () =>
          tx.orm.public.MetricaRuta.create({
            ejecucionId: ejecucion.id,
            ...tuple,
            periodo: metric.periodo,
            vuelosTotales: 1,
          }),
        /unique constraint/i,
      );
      await tx.orm.public.MetricaRuta.create({
        ejecucionId: ejecucion.id,
        ...tuple,
        periodo: '2026-10-01',
        vuelosTotales: 100,
        vuelosPuntuales: 100,
      });
      expect(metric.ejecucionId).toBe(ejecucion.id);
      // A monthly aggregate may contain manual operations and several imported sources.
      await tx.execute(
        tx.raw
          .sql`UPDATE metricas_ruta SET ejecucion_id=NULL WHERE origen_id=${origen.id}`
          .affectedCount()
          .build(),
      );
      const [combined] = await tx.query(
        tx.raw.sql`
        SELECT (100.0 * sum(vuelos_puntuales) / NULLIF(sum(vuelos_totales - vuelos_cancelados), 0))::float8 AS otp
        FROM metricas_ruta WHERE origen_id = ${origen.id}
      `
          .returnsRow({
            otp: 'pg/float8@1',
          })
          .build(),
      );
      expect(combined.otp).toBeCloseTo((100 * 102) / 104);
      await tx.orm.public.MetricaRuta.where({
        ...tuple,
        periodo: metric.periodo,
      }).update({
        vuelosTotales: 1,
        vuelosCancelados: 1,
        vuelosDesviados: 0,
        vuelosPuntuales: 0,
        demoraLlegadaTotalMinutos: 0n,
      });
      const [empty] = await tx.query(
        tx.raw.sql`
        SELECT (100.0 * vuelos_puntuales / NULLIF(vuelos_totales - vuelos_cancelados, 0))::float8 AS otp
        FROM metricas_ruta WHERE origen_id = ${tuple.origenId} AND periodo = ${metric.periodo}::date
      `
          .returnsRow({
            otp: { codecId: 'pg/float8@1', nullable: true },
          })
          .build(),
      );
      expect(empty.otp).toBeNull();
    });
  });

  it('combines airport and aerolinea filters in the database', async () => {
    await isolated(async (tx) => {
      const paisId = await paisFixture(tx, 'Audit');
      const aeropuertos = [0, 1, 2].map((index) => ({
        id: randomUUID(),
        nombre: 'Audit airport',
        paisId,
        iata: `QX${String.fromCharCode(65 + index)}`,
        latitud: index,
        longitud: index,
        ubicacion: ubicacionAeropuerto(index, index),
      }));
      await tx.orm.public.Aeropuerto.createAndCount(aeropuertos);
      const aerolinea = 'Z1';
      const rutas = [
        {
          id: randomUUID(),
          origenId: aeropuertos[0].id,
          destinoId: aeropuertos[1].id,
          codigoAerolinea: aerolinea,
        },
        {
          id: randomUUID(),
          origenId: aeropuertos[0].id,
          destinoId: aeropuertos[1].id,
          codigoAerolinea: 'Z2',
        },
        {
          id: randomUUID(),
          origenId: aeropuertos[2].id,
          destinoId: aeropuertos[1].id,
          codigoAerolinea: aerolinea,
        },
      ];
      for (const ruta of rutas) await crearOfertaFixture(tx, ruta);
      const module = await services(tx);
      try {
        const found = await module
          .get(RutasService)
          .explorar({ origenId: aeropuertos[0].id, origen: 'qxa', aerolinea });
        expect(found.map((route) => route.id)).toEqual([rutas[0].id]);
      } finally {
        await module.close();
      }
    });
  });

  it('paginates aerolineas with offset, activa-first ordering and literal search characters', async () => {
    await isolated(async (tx) => {
      const prefix = `Audit_%${randomUUID()}`;
      await tx.orm.public.Aerolinea.createAndCount([
        { nombre: `${prefix} A`, activa: false },
        { nombre: `${prefix} B`, activa: true },
        { nombre: `${prefix} C`, activa: true },
      ]);
      const module = await services(tx);
      try {
        const service = module.get(AerolineasService);
        const first = await service.listar({ q: prefix, page: 1, limit: 1 });
        const second = await service.listar({ q: prefix, page: 2, limit: 1 });
        const last = await service.listar({ q: prefix, page: 3, limit: 1 });
        expect([
          first.datos[0].nombre,
          second.datos[0].nombre,
          last.datos[0].nombre,
        ]).toEqual([`${prefix} B`, `${prefix} C`, `${prefix} A`]);
        expect(second).toMatchObject({ total: 3, pagina: 2, limite: 1 });
      } finally {
        await module.close();
      }
    });
  });

  it('selects public user fields and persists rol changes', async () => {
    await isolated(async (tx) => {
      const user = await tx.orm.public.Usuario.create({
        correo: `${randomUUID()}@example.test`,
        hashContrasena: 'private',
        rol: 'OPERATOR',
      });
      const module = await services(tx);
      try {
        const service = module.get(UsuariosService);
        const profile = await service.buscarPorId(user.id);
        expect(profile).not.toHaveProperty('hashContrasena');
        expect(profile).not.toHaveProperty('actualizadoEn');
        expect(profile.creadoEn).toBeInstanceOf(Date);
        expect(profile.rol).toBe('OPERATOR');
        await service.actualizar(user.id, { rol: 'ADMIN' });
        expect((await service.buscarPorId(user.id)).rol).toBe('ADMIN');
      } finally {
        await module.close();
      }
    });
  });
});
