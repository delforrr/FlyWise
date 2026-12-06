/**
 * GDACS (Sistema Global de Alerta y Coordinación de Desastres, ONU y Comisión Europea).
 * API de búsqueda de eventos en GeoJSON, verificada el 2026-12-06:
 * `geteventlist/SEARCH` pagina de a 100, filtra por fechas, nivel de alerta y país (ISO
 * alfa-3; un código alfa-2 coincide por subcadena y devuelve otros países), y responde
 * 200 sin cuerpo cuando no hay eventos. Cada evento trae un punto (epicentro, centro del
 * ciclón o centroide), el nivel de alerta y los países afectados (alfa-2).
 */
import type { EventoGdacs, NivelAlerta } from '../dominio/eventos.js';

const BASE = 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH';
const NIVELES: Record<string, NivelAlerta> = {
  green: 'verde',
  orange: 'naranja',
  red: 'rojo',
};
const ISO3 = /^[A-Z]{3}$/;

const dia = (fecha: Date) => fecha.toISOString().slice(0, 10);

/**
 * Eventos entre dos fechas. Con país, todos los niveles de ese país; sin país, solo
 * naranja y rojo de todo el mundo (los verdes globales ocupan varias páginas).
 */
export function urlEventos(desde: Date, hasta: Date, iso3?: string | null) {
  const pais = iso3 && ISO3.test(iso3) ? iso3 : null;
  const parametros = new URLSearchParams({
    fromdate: dia(desde),
    todate: dia(hasta),
    alertlevel: pais ? 'green;orange;red' : 'orange;red',
  });
  if (pais) parametros.set('country', pais);
  return `${BASE}?${parametros.toString()}`;
}

interface Propiedades {
  eventtype?: string;
  eventid?: number;
  episodeid?: number;
  name?: string;
  alertlevel?: string;
  fromdate?: string;
  todate?: string;
  url?: { report?: string };
  severitydata?: { severitytext?: string };
  affectedcountries?: { iso2?: string }[];
}

interface Feature {
  geometry?: { type?: string; coordinates?: unknown };
  properties?: Propiedades;
}

function punto(geometria: Feature['geometry']) {
  const [lon, lat] = Array.isArray(geometria?.coordinates)
    ? (geometria.coordinates as unknown[])
    : [];
  return typeof lat === 'number' &&
    typeof lon === 'number' &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180
    ? { lat, lon }
    : null;
}

/** Las fechas de GDACS vienen en UTC sin zona: se marcan como tales. */
function fechaUtc(texto: string | undefined) {
  if (!texto) return null;
  const fecha = new Date(
    /[zZ]|[+-]\d\d:\d\d$/.test(texto) ? texto : `${texto}Z`,
  );
  return Number.isNaN(fecha.getTime()) ? null : fecha.toISOString();
}

function urlReporte(texto: string | undefined) {
  return texto?.startsWith('https://www.gdacs.org/') ? texto : null;
}

/** Lo indispensable de un evento: tipo, número, nivel, ubicación y fechas. */
function esencial(feature: Feature) {
  const p = feature.properties ?? {};
  const nivel = NIVELES[p.alertlevel?.toLowerCase() ?? ''];
  const ubicacion = punto(feature.geometry);
  const desde = fechaUtc(p.fromdate);
  if (!p.eventtype || !p.eventid || !nivel || !ubicacion || !desde) return null;
  return {
    id: `${p.eventtype}-${p.eventid}`,
    tipo: p.eventtype,
    nivel,
    ...ubicacion,
    desde,
    hasta: fechaUtc(p.todate) ?? desde,
  };
}

function evento(feature: Feature): EventoGdacs | null {
  const base = esencial(feature);
  if (!base) return null;
  const p = feature.properties ?? {};
  return {
    ...base,
    nombre: p.name?.trim() || base.tipo,
    severidad: p.severitydata?.severitytext?.trim() || null,
    paisesAfectados: (p.affectedcountries ?? [])
      .map((c) => c.iso2?.toUpperCase())
      .filter((c): c is string => Boolean(c)),
    url: urlReporte(p.url?.report),
  };
}

/** Eventos válidos sin repetir: de cada evento queda su episodio más reciente. */
export function interpretarEventos(respuesta: unknown): EventoGdacs[] {
  const features = (respuesta as { features?: Feature[] })?.features ?? [];
  const porId = new Map<string, { evento: EventoGdacs; episodio: number }>();
  for (const feature of features) {
    const actual = evento(feature);
    if (!actual) continue;
    const episodio = feature.properties?.episodeid ?? 0;
    const previo = porId.get(actual.id);
    if (!previo || episodio > previo.episodio)
      porId.set(actual.id, { evento: actual, episodio });
  }
  return [...porId.values()].map(({ evento: e }) => e);
}
