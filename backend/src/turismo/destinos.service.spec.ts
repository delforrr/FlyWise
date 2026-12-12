import { jest } from '@jest/globals';
import { ConflictException, NotFoundException } from '@nestjs/common';
import type { OtpService } from '../operaciones/otp/otp.service.js';
import type { CiudadWikidata } from './adaptador/wikidata.js';
import type { DestinosRepository } from './destinos.repository.js';
import { DestinosService } from './destinos.service.js';
import type { AeropuertoCiudad, LlegadaDirecta } from './dominio/destino.js';
import type { EventoGdacs } from './dominio/eventos.js';
import type { FuentesTurismo } from './fuentes-turismo.js';

const aeropuerto = (
  iata: string,
  extra: Partial<AeropuertoCiudad> = {},
): AeropuertoCiudad => ({
  coincidencias: 1,
  id: iata.toLowerCase(),
  iata,
  nombre: `Aeropuerto ${iata}`,
  ciudad: 'Buenos Aires',
  latitud: -34.7,
  longitud: -58.4,
  pais: 'Argentina',
  codigoIsoPais: 'AR',
  pedido: iata === 'EZE',
  ...extra,
});
const wikidata: CiudadWikidata = {
  id: 'Q1486',
  nombre: 'Buenos Aires',
  iatas: ['AEP', 'EZE'],
  coordenadas: { lat: -34.6, lon: -58.38 },
  archivoPortada: 'BA banner.jpg',
  archivoFoto: 'BA.jpg',
  articulos: { es: 'Buenos Aires', en: 'Buenos Aires' },
  iso3: 'ARG',
  datos: {
    monedas: [],
    idiomas: ['español'],
    husos: ['UTC−3'],
    enchufes: [],
    prefijo: '+54',
  },
};
const ciudadIndice = {
  iata: 'EZE',
  ciudad: 'Buenos Aires',
  pais: 'Argentina',
  codigoIsoPais: 'AR',
  aeropuertos: [
    { iata: 'EZE', nombre: 'Ezeiza' },
    { iata: 'AEP', nombre: 'Aeroparque' },
  ],
  cantidadRutas: 120,
};
const foto = {
  url: 'https://upload.wikimedia.org/x/960px-BA.jpg',
  ancho: 960,
  alto: 540,
  pagina: 'https://commons.wikimedia.org/wiki/File:BA.jpg',
  autor: 'Autor',
  licencia: 'CC BY 2.0',
  licenciaUrl: null,
};
const llegada = (origenIata: string): LlegadaDirecta => ({
  origenId: origenIata.toLowerCase(),
  origenIata,
  origenNombre: origenIata,
  origenCiudad: null,
  origenPais: 'X',
  destinoId: 'eze',
  destinoIata: 'EZE',
  aerolineas: 2,
});
const inundacion: EventoGdacs = {
  id: 'FL-1',
  tipo: 'FL',
  nivel: 'naranja',
  nombre: 'Flood',
  lat: -34,
  lon: -58,
  desde: new Date().toISOString(),
  hasta: new Date().toISOString(),
  severidad: null,
  paisesAfectados: ['AR'],
  url: null,
};

function crear(aeropuertos = [aeropuerto('EZE'), aeropuerto('AEP')]) {
  const repository = {
    aeropuertosDeCiudad: jest.fn(() => Promise.resolve(aeropuertos)),
    llegadasDirectas: jest.fn(() =>
      Promise.resolve([llegada('MIA'), llegada('GRU')]),
    ),
    distanciasKm: jest.fn(() => Promise.resolve(new Map([['FL-1', 50]]))),
    ciudades: jest.fn(() => Promise.resolve([])),
  };
  const fuentes = {
    ciudadWikidata: jest.fn(() =>
      Promise.resolve<CiudadWikidata | null>(wikidata),
    ),
    guia: jest.fn(() => Promise.resolve(null)),
    portada: jest.fn(() => Promise.resolve(null)),
    galeria: jest.fn<
      (archivos: string[], ancho?: number) => Promise<Record<string, unknown>>
    >(() => Promise.resolve({})),
    imagenesEntidades: jest.fn<
      (ids: string[]) => Promise<Record<string, string>>
    >(() => Promise.resolve({})),
    eventos: jest.fn(() => Promise.resolve([inundacion])),
    pronostico: jest.fn(() =>
      Promise.resolve({
        zonaHoraria: 'America/Argentina/Buenos_Aires',
        actual: null,
        dias: [],
      }),
    ),
    climaMensual: jest.fn(() =>
      Promise.resolve([
        { mes: 1, maxima: 30, minima: 20, lluvia: 100 },
        { mes: 4, maxima: 23, minima: 13, lluvia: 60 },
        { mes: 7, maxima: 15, minima: 6, lluvia: 60 },
      ]),
    ),
  };
  const otp = {
    leerPuntualidad: jest.fn(() =>
      Promise.resolve({
        periodo: '2026-11',
        de: (par: { origenId: string }) => ({
          resultado:
            par.origenId === 'gru'
              ? { otp15: 90, nivel: 'ALTA' }
              : { otp15: null, nivel: 'SIN_DATOS' },
        }),
      }),
    ),
  };
  const servicio = new DestinosService(
    repository as unknown as DestinosRepository,
    fuentes as unknown as FuentesTurismo,
    otp as unknown as OtpService,
  );
  return { servicio, repository, fuentes };
}

describe('DestinosService', () => {
  beforeEach(() =>
    jest.spyOn(console, 'warn').mockImplementation(() => undefined),
  );
  afterEach(() => jest.restoreAllMocks());

  it('agrupa la ciudad y combina datos, eventos cercanos y llegadas con el par destacado', async () => {
    const { servicio, fuentes, repository } = crear();
    const ficha = await servicio.consultar('eze', 'mia');
    expect(ficha.ciudad).toMatchObject({
      iata: 'EZE',
      nombre: 'Buenos Aires',
      centro: { lat: -34.6, lon: -58.38 },
    });
    expect(ficha.ciudad.aeropuertos.map((a) => a.iata)).toEqual(['EZE', 'AEP']);
    expect(fuentes.ciudadWikidata).toHaveBeenCalledWith(
      ['EZE', 'AEP'],
      'Buenos Aires',
    );
    expect(fuentes.guia).toHaveBeenCalledWith(
      expect.objectContaining({
        paisEn: 'Argentina',
        articulos: wikidata.articulos,
      }),
    );
    expect(fuentes.eventos).toHaveBeenCalledWith('ARG', expect.any(Date));
    expect(repository.distanciasKm).toHaveBeenCalledWith(
      { lat: -34.6, lon: -58.38 },
      [inundacion],
    );
    expect(ficha.eventos?.eventos).toEqual([
      { ...inundacion, distanciaKm: 50 },
    ]);
    expect(ficha.datosPracticos).toMatchObject({
      fuente: 'Wikidata',
      prefijo: '+54',
    });
    expect(ficha.llegadas).toMatchObject({ periodo: '2026-11', origen: 'MIA' });
    expect(
      ficha.llegadas?.llegadas.map((l) => [l.origenIata, l.destacada]),
    ).toEqual([
      ['MIA', true],
      ['GRU', false],
    ]);
    expect(ficha.errores).toEqual([]);
  });

  it('una fuente caída deja su bloque en null y se informa en errores', async () => {
    const { servicio, fuentes } = crear();
    fuentes.ciudadWikidata.mockRejectedValue(new Error('SPARQL 502'));
    fuentes.eventos.mockRejectedValue(new Error('GDACS caído'));
    const ficha = await servicio.consultar('EZE');
    expect(ficha.errores).toEqual(['datos', 'eventos']);
    expect(ficha.datosPracticos).toBeNull();
    expect(ficha.eventos).toBeNull();
    // Sin Wikidata la guía se busca por título y el centro sale de los aeropuertos.
    expect(fuentes.guia).toHaveBeenCalledWith(
      expect.not.objectContaining({ articulos: expect.anything() }),
    );
    expect(fuentes.portada).not.toHaveBeenCalled();
    expect(ficha.ciudad.centro).toEqual({ lat: -34.7, lon: -58.4 });
    expect(ficha.llegadas?.llegadas).toHaveLength(2);
  });

  it('la portada es la foto de la ciudad y la galería suma las imágenes de la guía', async () => {
    const { servicio, fuentes } = crear();
    fuentes.guia.mockResolvedValue({
      fuente: 'Wikivoyage',
      secciones: [],
      archivos: [{ archivo: 'Obelisco.jpg', leyenda: 'El Obelisco' }],
    } as never);
    fuentes.galeria.mockResolvedValue({ 'Obelisco.jpg': foto });
    const ficha = await servicio.consultar('EZE');
    expect(fuentes.portada).toHaveBeenCalledWith('BA.jpg');
    // La foto de Wikidata ya es la portada: no se repite en la galería.
    expect(fuentes.galeria).toHaveBeenCalledWith(['Obelisco.jpg']);
    expect(ficha.galeria).toEqual([{ ...foto, leyenda: 'El Obelisco' }]);
    expect(ficha.guia).not.toHaveProperty('archivos');
  });

  it('si Commons falla, la galería queda en null y se informa', async () => {
    const { servicio, fuentes } = crear();
    fuentes.guia.mockResolvedValue({
      secciones: [],
      archivos: [{ archivo: 'Obelisco.jpg', leyenda: null }],
    } as never);
    fuentes.galeria.mockRejectedValue(new Error('Commons 429'));
    const ficha = await servicio.consultar('EZE');
    expect(ficha.galeria).toBeNull();
    expect(ficha.errores).toEqual(['galeria']);
  });

  it('el clima suma el pronóstico, los promedios y la mejor época con su fuente', async () => {
    const { servicio, fuentes } = crear();
    const ficha = await servicio.consultar('EZE');
    expect(fuentes.pronostico).toHaveBeenCalledWith(ficha.ciudad.centro);
    expect(ficha.clima).toMatchObject({
      zonaHoraria: 'America/Argentina/Buenos_Aires',
      mejorEpoca: { meses: [4], criterio: 'rango' },
      fuente: 'Open-Meteo',
      licencia: 'CC BY 4.0',
    });
  });

  it('sin promedios el clima sigue sin mejor época; sin pronóstico, el bloque falla', async () => {
    const { servicio, fuentes } = crear();
    fuentes.climaMensual.mockRejectedValue(new Error('archivo caído'));
    const sinHistorico = await servicio.consultar('EZE');
    expect(sinHistorico.clima).toMatchObject({
      mensual: null,
      mejorEpoca: null,
    });
    expect(sinHistorico.errores).toEqual([]);
    fuentes.pronostico.mockRejectedValue(new Error('Open-Meteo 503'));
    const sinPronostico = await servicio.consultar('EZE');
    expect(sinPronostico.clima).toBeNull();
    expect(sinPronostico.errores).toEqual(['clima']);
  });

  it('las atracciones visibles llevan la foto propia o la de su entidad en Wikidata', async () => {
    const { servicio, fuentes } = crear();
    fuentes.guia.mockResolvedValue({
      secciones: [
        {
          clave: 'ver',
          parrafos: [],
          listados: [
            { nombre: 'Cabildo', archivo: 'cabildo.jpg', wikidata: null },
            { nombre: 'Colón', archivo: null, wikidata: 'Q1' },
          ],
        },
      ],
      archivos: [],
    } as never);
    fuentes.imagenesEntidades.mockResolvedValue({ Q1: 'Teatro Colón.jpg' });
    fuentes.galeria.mockResolvedValue({
      'Cabildo.jpg': foto,
      'Teatro Colón.jpg': foto,
    });
    const ficha = await servicio.consultar('EZE');
    expect(fuentes.imagenesEntidades).toHaveBeenCalledWith(['Q1']);
    expect(fuentes.galeria).toHaveBeenCalledWith(
      ['Cabildo.jpg', 'Teatro Colón.jpg'],
      480,
    );
    expect(ficha.guia?.secciones[0].listados).toEqual([
      { nombre: 'Cabildo', imagen: foto },
      { nombre: 'Colón', imagen: foto },
    ]);
  });

  it('si las fotos de atracciones fallan, los listados siguen sin foto y sin error', async () => {
    const { servicio, fuentes } = crear();
    fuentes.guia.mockResolvedValue({
      secciones: [
        {
          clave: 'ver',
          parrafos: [],
          listados: [{ nombre: 'Colón', wikidata: 'Q1' }],
        },
      ],
    } as never);
    fuentes.imagenesEntidades.mockRejectedValue(new Error('SPARQL 429'));
    const ficha = await servicio.consultar('EZE');
    expect(ficha.guia?.secciones[0].listados).toEqual([
      { nombre: 'Colón', imagen: null },
    ]);
    expect(ficha.errores).toEqual([]);
  });

  it('responde 404 si no existe y 409 si el código es ambiguo', async () => {
    await expect(crear([]).servicio.consultar('XXX')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      crear([aeropuerto('EZE', { coincidencias: 2 })]).servicio.consultar(
        'EZE',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('el índice suma el nombre de Wikidata y una miniatura de la portada', async () => {
    const { servicio, repository, fuentes } = crear();
    repository.ciudades.mockResolvedValue([ciudadIndice] as never);
    fuentes.portada.mockResolvedValue(foto as never);
    const [ciudad] = await servicio.destacados();
    expect(ciudad).toEqual({ ...ciudadIndice, nombreEs: 'Buenos Aires', foto });
    expect(fuentes.ciudadWikidata).toHaveBeenCalledWith(
      ['EZE', 'AEP'],
      'Buenos Aires',
    );
    expect(fuentes.portada).toHaveBeenCalledWith('BA.jpg', 960);
  });

  it('una fuente caída deja la ciudad sin foto pero no rompe la lista', async () => {
    const { servicio, repository, fuentes } = crear();
    repository.ciudades.mockResolvedValue([ciudadIndice] as never);
    fuentes.ciudadWikidata.mockRejectedValue(new Error('SPARQL 429'));
    expect(await servicio.buscar('buenos')).toEqual([
      { ...ciudadIndice, nombreEs: null, foto: null },
    ]);
    fuentes.ciudadWikidata.mockResolvedValue(wikidata);
    fuentes.portada.mockRejectedValue(new Error('Commons caído'));
    expect(await servicio.buscar('buenos')).toEqual([
      { ...ciudadIndice, nombreEs: 'Buenos Aires', foto: null },
    ]);
  });

  it('busca con el texto recortado y destaca con su propio límite', async () => {
    const { servicio, repository } = crear();
    await servicio.buscar('  buenos ');
    await servicio.destacados();
    expect(repository.ciudades.mock.calls).toEqual([
      [{ texto: 'buenos', limite: 10 }],
      [{ texto: '', limite: 12 }],
    ]);
  });
});
