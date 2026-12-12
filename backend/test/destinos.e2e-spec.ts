import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import { crearValidationPipe } from '../src/common/validacion/validation-pipe.js';
import { ubicacionAeropuerto } from '../src/catalogo/aeropuertos/ubicacion.js';
import {
  createDatabase,
  type Transaction,
} from '../src/infraestructura/postgres/db.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { OtpRepository } from '../src/operaciones/otp/infraestructura/otp.repository.js';
import { OtpService } from '../src/operaciones/otp/otp.service.js';
import { crearPedirJson } from '../src/turismo/adaptador/pedir-json.js';
import { DestinosController } from '../src/turismo/destinos.controller.js';
import { DestinosRepository } from '../src/turismo/destinos.repository.js';
import { DestinosService } from '../src/turismo/destinos.service.js';
import { ItinerarioService } from '../src/turismo/itinerario.service.js';
import { PreciosService } from '../src/turismo/precios.service.js';
import { ConfigService } from '@nestjs/config';
import {
  FuentesTurismo,
  PEDIR_JSON_TURISMO,
} from '../src/turismo/fuentes-turismo.js';
import { crearAeropuertoFixture } from './helpers/esquema-fixture.js';
import { fixtureTurismo } from './helpers/fixtures-turismo.js';
import { crearOfertaFixture } from './helpers/oferta-fixture.js';

interface Ficha {
  ciudad: { iata: string; nombre: string; aeropuertos: { iata: string }[] };
  portada: { autor: string } | null;
  galeria: { leyenda: string | null }[] | null;
  guia: { idioma: string; secciones: { clave: string }[] } | null;
  datosPracticos: { prefijo: string } | null;
  eventos: { eventos: { id: string; distanciaKm: number }[] } | null;
  llegadas: {
    periodo: string;
    llegadas: {
      origenIata: string;
      destacada: boolean;
      otp15: number | null;
    }[];
  } | null;
  clima: {
    dias: unknown[];
    mensual: unknown[] | null;
    mejorEpoca: { meses: number[] } | null;
  } | null;
  errores: string[];
}

const feature = (eventid: number, lat: number, lon: number) => ({
  geometry: { type: 'Point', coordinates: [lon, lat] },
  properties: {
    eventtype: 'FL',
    eventid,
    alertlevel: 'Orange',
    name: `Inundación ${eventid}`,
    fromdate: '2099-11-10T00:00:00',
    todate: '2099-11-12T00:00:00',
  },
});

/** Respuesta por lotes de Commons: solo el primer título es una foto apta para la galería. */
function lote(titulos: string) {
  const [primero, ...resto] = titulos.split('|');
  const pagina = (title: string, mime: string) => ({
    title,
    imageinfo: [
      {
        thumburl: `https://upload.wikimedia.org/x/${encodeURIComponent(title)}`,
        descriptionurl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(title)}`,
        mime,
        width: 3000,
        height: 2000,
      },
    ],
  });
  return {
    query: {
      pages: [
        pagina(primero, 'image/jpeg'),
        ...resto.map((t) => pagina(t, 'image/svg+xml')),
      ],
    },
  };
}

/** fetch de prueba: responde las fuentes con fixtures reales, sin red. */
function fetchFalso(pedidos: string[], wikivoyage429: { activo: boolean }) {
  const json = (cuerpo: unknown, status = 200) =>
    Promise.resolve(new Response(JSON.stringify(cuerpo), { status }));
  return (entrada: string) => {
    const url = new URL(entrada);
    pedidos.push(url.hostname);
    if (url.hostname === 'query.wikidata.org')
      return json(fixtureTurismo('wikidata-ciudades'));
    if (url.hostname === 'commons.wikimedia.org')
      return json(
        url.searchParams.get('iiprop')?.includes('size')
          ? lote(url.searchParams.get('titles') ?? '')
          : fixtureTurismo('commons-portada'),
      );
    if (url.hostname === 'api.open-meteo.com')
      return json(fixtureTurismo('open-meteo-pronostico'));
    if (url.hostname === 'archive-api.open-meteo.com')
      return json(fixtureTurismo('open-meteo-historico'));
    if (url.hostname === 'www.gdacs.org')
      // Una inundación a ~12 km del centro de Buenos Aires y otra a miles de km.
      return json({ features: [feature(1, -34.5, -58.4), feature(2, 40, 0)] });
    if (wikivoyage429.activo) return json({}, 429);
    return json(fixtureTurismo('wikivoyage-madrid-es'));
  };
}

async function sembrar(tx: Transaction) {
  const pais = await tx.orm.public.Pais.create({
    nombre: 'País QZ',
    codigoIso: 'AR',
  });
  const aeropuerto = (
    iata: string,
    ciudad: string | null,
    archivadoEn: string | null = null,
  ) =>
    crearAeropuertoFixture(tx, {
      nombre: `Aeropuerto ${iata}`,
      ciudad,
      iata,
      paisId: pais.id,
      latitud: -34.7,
      longitud: -58.4,
      ubicacion: ubicacionAeropuerto(-34.7, -58.4),
      archivadoEn,
    });
  const norte = await aeropuerto('QZA', 'Ciudad Qzñ');
  const sur = await aeropuerto('QZB', 'Ciudad QZÑ (Sur)');
  await aeropuerto('QZX', 'Ciudad Qzñ', '2099-01-01 00:00:00');
  const origen = await aeropuerto('QZO', 'Otra Qz');
  const otro = await aeropuerto('QZP', 'Otra Qz');
  for (const [o, d] of [
    [origen, norte],
    [otro, sur],
    [norte, origen],
  ])
    await crearOfertaFixture(tx, {
      origenId: o.id,
      destinoId: d.id,
      codigoAerolinea: 'QZ',
    });
  const aerolinea = await tx.orm.public.Aerolinea.create({
    nombre: 'Turismo QZ',
    iata: 'Q9',
  });
  await tx.orm.public.MetricaRuta.create({
    origenId: origen.id,
    destinoId: norte.id,
    periodo: '2099-10-01',
    aerolineaId: aerolinea.id,
    vuelosTotales: 100,
    vuelosPuntuales: 88,
    fuentes: ['BTS'],
    actualizadoEn: '2099-11-01 00:00:00',
  });
}

/** La API de destinos sobre la transacción de la prueba, con las fuentes respondidas por `fetch`. */
async function crearApp(
  tx: Transaction,
  fetch: typeof globalThis.fetch,
  entorno: Record<string, string> = {},
) {
  const module = await Test.createTestingModule({
    controllers: [DestinosController],
    providers: [
      DestinosService,
      ItinerarioService,
      PreciosService,
      {
        provide: ConfigService,
        useValue: { get: (clave: string) => entorno[clave] },
      },
      DestinosRepository,
      FuentesTurismo,
      OtpService,
      OtpRepository,
      { provide: PEDIR_JSON_TURISMO, useValue: crearPedirJson({ fetch }) },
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
  const app = module.createNestApplication();
  app.useGlobalPipes(crearValidationPipe());
  await app.init();
  return app;
}

/** Guía con atracciones ubicadas: dos en el centro, una en La Boca y una sin entidad. */
const GUIA_ITINERARIO = {
  parse: {
    title: 'Ciudad Qzñ',
    wikitext: [
      'Introducción.',
      '== Ver ==',
      '* {{ver|nombre=Obelisco|lat=-34.6037|long=-58.3816|wikidata=Q200}}',
      '* {{ver|nombre=Caminito|lat=-34.6393|long=-58.3627|wikidata=Q300}}',
      '* {{ver|nombre=Plaza de Mayo|lat=-34.6083|long=-58.3712}}',
      '== Hacer ==',
      '* {{hacer|nombre=Teatro Colón|lat=-34.6011|long=-58.3833|wikidata=Q400}}',
      '* {{hacer|nombre=Sin ubicación|wikidata=Q500}}',
    ].join('\n'),
  },
};

/** Fuentes del itinerario: ciudad y sitelinks de Wikidata, la guía y Commons sin fotos. */
function fetchItinerario(sitelinksCaidos: { activo: boolean }) {
  const json = (cuerpo: unknown, status = 200) =>
    Promise.resolve(new Response(JSON.stringify(cuerpo), { status }));
  const fila = (id: string, enlaces: number) => ({
    item: { value: `http://www.wikidata.org/entity/${id}` },
    enlaces: { value: String(enlaces) },
  });
  return (entrada: string) => {
    const url = new URL(entrada);
    const consulta = url.searchParams.get('query') ?? '';
    if (url.hostname === 'query.wikidata.org' && consulta.includes('sitelinks'))
      return sitelinksCaidos.activo
        ? json({}, 503)
        : json({
            results: {
              bindings: [fila('Q300', 120), fila('Q200', 80), fila('Q400', 95)],
            },
          });
    if (url.hostname === 'query.wikidata.org')
      return json(
        consulta.includes('P18')
          ? { results: { bindings: [] } }
          : fixtureTurismo('wikidata-ciudades'),
      );
    if (url.hostname === 'commons.wikimedia.org')
      return json({ query: { pages: [] } });
    return json(GUIA_ITINERARIO);
  };
}

describe('Módulo turístico por HTTP', () => {
  const db = createDatabase();
  afterAll(() => db.close());
  afterEach(() => jest.restoreAllMocks());

  it('arma la ficha de la ciudad, degrada por fuente y busca destinos', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2099-11-15T12:00:00Z'));
    const rollback = new Error('rollback destinos');
    let app: INestApplication | undefined;
    const pedidos: string[] = [];
    const wikivoyage429 = { activo: false };
    try {
      await db.transaction(async (tx) => {
        await sembrar(tx);
        app = await crearApp(
          tx,
          fetchFalso(pedidos, wikivoyage429) as unknown as typeof fetch,
        );
        const api = request(app.getHttpServer() as Server);

        const { body: ficha } = (await api
          .get('/destinos/qzb')
          .query({ origen: 'qzo' })
          .expect(200)) as { body: Ficha };
        // QZB y QZA son la misma ciudad (tildes, mayúsculas y paréntesis aparte); QZX está archivado.
        expect(ficha.ciudad.iata).toBe('QZB');
        expect(ficha.ciudad.aeropuertos.map((a) => a.iata)).toEqual([
          'QZB',
          'QZA',
        ]);
        expect(ficha.ciudad.nombre).toBe('Buenos Aires');
        expect(ficha.portada?.autor).toMatch(/Pablo Dodda/);
        expect(ficha.guia?.idioma).toBe('es');
        // Galería: las imágenes del artículo, con la leyenda de su epígrafe.
        expect(ficha.galeria).toEqual([
          expect.objectContaining({ leyenda: 'Museo del Prado' }),
        ]);
        expect(ficha.datosPracticos?.prefijo).toBe('+54');
        expect(ficha.eventos?.eventos.map((e) => e.id)).toEqual(['FL-1']);
        expect(ficha.eventos?.eventos[0].distanciaKm).toBeLessThan(20);
        // Clima: cinco días de pronóstico y los doce promedios del histórico.
        expect(ficha.clima?.dias).toHaveLength(5);
        expect(ficha.clima?.mensual).toHaveLength(12);
        expect(ficha.clima?.mejorEpoca?.meses.length).toBeGreaterThan(0);
        expect(ficha.llegadas?.periodo).toBe('2099-10');
        expect(
          ficha.llegadas?.llegadas.map((l) => [
            l.origenIata,
            l.destacada,
            l.otp15,
          ]),
        ).toEqual([
          ['QZO', true, 88],
          ['QZP', false, null],
        ]);
        expect(ficha.errores).toEqual([]);

        // Un 429 de Wikivoyage deja la guía en null y el resto de la ficha sigue.
        wikivoyage429.activo = true;
        const { body: degradada } = (await api
          .get('/destinos/QZO')
          .expect(200)) as { body: Ficha };
        expect(degradada.errores).toEqual(['guia']);
        expect(degradada.guia).toBeNull();
        expect(degradada.datosPracticos).not.toBeNull();
        expect(degradada.llegadas?.llegadas.map((l) => l.origenIata)).toEqual([
          'QZA',
        ]);

        const { body: encontrados } = (await api
          .get('/destinos')
          .query({ q: 'ciudad qzn' })
          .expect(200)) as { body: { iata: string; aeropuertos: unknown[] }[] };
        expect(encontrados).toEqual([
          expect.objectContaining({
            iata: 'QZA',
            aeropuertos: expect.any(Array),
          }),
        ]);
        expect(encontrados[0].aeropuertos).toHaveLength(2);
        const { body: porIata } = (await api
          .get('/destinos')
          .query({ q: 'qzp' })
          .expect(200)) as { body: { iata: string; ciudad: string }[] };
        expect(porIata[0]).toMatchObject({ ciudad: 'Otra Qz' });
        const { body: destacados } = (await api
          .get('/destinos/destacados')
          .expect(200)) as {
          body: { iata: string; nombreEs: string | null; foto: unknown }[];
        };
        // Cada ciudad trae su nombre de Wikidata y la miniatura de Commons.
        expect(destacados.find((c) => c.iata === 'QZA')).toMatchObject({
          nombreEs: 'Buenos Aires',
          foto: expect.objectContaining({
            autor: expect.stringMatching(/Pablo Dodda/),
          }),
        });

        await api.get('/destinos/QZX').expect(404);
        await api.get('/destinos/QZAA').expect(400);
        await api.get('/destinos/QZA').query({ origen: 'xx' }).expect(400);
        await api.get('/destinos').query({ q: 'q' }).expect(400);
        expect(pedidos).not.toContain('travel.gc.ca');
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    } finally {
      await app?.close();
    }
  }, 30000);

  it('sugiere un itinerario por días con las atracciones más populares', async () => {
    const rollback = new Error('rollback itinerario');
    let app: INestApplication | undefined;
    const sitelinksCaidos = { activo: false };
    interface Itinerario {
      dias: number;
      guia: { titulo: string } | null;
      itinerario: {
        dia: number;
        km: number;
        paradas: {
          nombre: string;
          popularidad: number;
          kmDesdeAnterior: number | null;
          wikidataUrl: string | null;
        }[];
      }[];
    }
    try {
      await db.transaction(async (tx) => {
        await sembrar(tx);
        app = await crearApp(
          tx,
          fetchItinerario(sitelinksCaidos) as unknown as typeof fetch,
        );
        const api = request(app.getHttpServer() as Server);
        const leer = async (dias?: number) =>
          (
            (await api
              .get('/destinos/QZA/itinerario')
              .query(dias ? { dias } : {})
              .expect(200)) as { body: Itinerario }
          ).body;

        const tresDias = await leer();
        expect(tresDias.dias).toBe(3);
        expect(tresDias.guia?.titulo).toBe('Ciudad Qzñ');
        // Cuatro con ubicación en tres días: arranca por la más popular y no se pierde ninguna.
        const paradas = tresDias.itinerario.flatMap((d) => d.paradas);
        expect(paradas.map((p) => p.nombre).sort()).toEqual([
          'Caminito',
          'Obelisco',
          'Plaza de Mayo',
          'Teatro Colón',
        ]);
        expect(paradas[0]).toMatchObject({
          nombre: 'Caminito',
          popularidad: 120,
          kmDesdeAnterior: null,
          wikidataUrl: 'https://www.wikidata.org/wiki/Q300',
        });

        // En un día, el recorrido mide las distancias con PostGIS: Obelisco–Colón ≈ 0,3 km.
        const [unDia] = (await leer(1)).itinerario;
        expect(unDia.paradas.map((p) => p.nombre)).toEqual([
          'Caminito',
          'Plaza de Mayo',
          'Obelisco',
          'Teatro Colón',
        ]);
        expect(unDia.paradas[3].kmDesdeAnterior).toBeGreaterThan(0.2);
        expect(unDia.paradas[3].kmDesdeAnterior).toBeLessThan(0.5);
        expect(unDia.km).toBeGreaterThan(4);

        // Sin popularidad de Wikidata, el itinerario sale igual con el orden de la guía.
        sitelinksCaidos.activo = true;
        const [sinPopularidad] = (await leer(1)).itinerario;
        expect(sinPopularidad.paradas[0].nombre).toBe('Obelisco');

        await api
          .get('/destinos/QZA/itinerario')
          .query({ dias: 0 })
          .expect(400);
        await api
          .get('/destinos/QZA/itinerario')
          .query({ dias: 6 })
          .expect(400);
        await api.get('/destinos/QZX/itinerario').expect(404);
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    } finally {
      await app?.close();
    }
  }, 30000);

  it('cotiza precios orientativos con el token en el encabezado', async () => {
    const rollback = new Error('rollback precios');
    let app: INestApplication | undefined;
    const encabezados: (string | null)[] = [];
    const fetchPrecios = (entrada: string, init?: RequestInit) => {
      encabezados.push(new Headers(init?.headers).get('x-access-token'));
      expect(new URL(entrada).searchParams.get('origin')).toBe('QZO');
      return Promise.resolve(
        new Response(JSON.stringify(fixtureTurismo('travelpayouts-mensual'))),
      );
    };
    interface Precios {
      configurado: boolean;
      origenAeropuerto: { iata: string; ciudad: string | null } | null;
      precios: { precio: number }[];
    }
    try {
      await db.transaction(async (tx) => {
        await sembrar(tx);
        app = await crearApp(tx, fetchPrecios as unknown as typeof fetch, {
          TRAVELPAYOUTS_TOKEN: 'token-de-prueba',
        });
        const api = request(app.getHttpServer() as Server);
        const { body } = (await api
          .get('/destinos/QZA/precios')
          .query({ origen: 'qzo' })
          .expect(200)) as { body: Precios };
        expect(body.configurado).toBe(true);
        expect(body.origenAeropuerto).toMatchObject({
          iata: 'QZO',
          ciudad: 'Otra Qz',
        });
        const valores = body.precios.map((p) => p.precio);
        expect(valores.length).toBeGreaterThan(1);
        expect(valores).toEqual([...valores].sort((a, b) => a - b));
        expect(encabezados).toEqual(['token-de-prueba']);
        await api
          .get('/destinos/QZA/precios')
          .query({ origen: 'x' })
          .expect(400);
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    } finally {
      await app?.close();
    }
  }, 30000);
});
