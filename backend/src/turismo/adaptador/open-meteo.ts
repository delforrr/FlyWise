/**
 * Open-Meteo (open-meteo.com): pronóstico y reanálisis histórico ERA5, sin clave y con
 * licencia CC BY 4.0. Verificado el 2026-12-09:
 * - `/v1/forecast` con `current` y `daily` devuelve arrays paralelos por día, en la zona
 *   horaria de la ciudad con `timezone=auto`.
 * - `archive-api/v1/archive` devuelve los valores diarios observados entre dos fechas
 *   (≈ 50 KB para cinco años), con `null` en los días sin dato.
 */
import type { DiaHistorico } from '../dominio/clima.js';

const PRONOSTICO = 'https://api.open-meteo.com/v1/forecast';
const HISTORICO = 'https://archive-api.open-meteo.com/v1/archive';
export const DIAS_PRONOSTICO = 5;
/** Años completos que promedia la «mejor época»: suaviza un año atípico. */
export const ANIOS_HISTORICO = 5;

export interface Coordenadas {
  lat: number;
  lon: number;
}

/** Dos decimales (≈ 1 km): suficiente para el clima y estable como clave de caché. */
export const redondear = ({ lat, lon }: Coordenadas): Coordenadas => ({
  lat: Math.round(lat * 100) / 100,
  lon: Math.round(lon * 100) / 100,
});

export interface ClimaActual {
  hora: string;
  temperatura: number;
  sensacion: number | null;
  codigo: number;
  esDeDia: boolean;
}

export interface DiaPronostico {
  fecha: string;
  codigo: number;
  maxima: number;
  minima: number;
  probabilidadLluvia: number | null;
}

export interface Pronostico {
  zonaHoraria: string | null;
  actual: ClimaActual | null;
  dias: DiaPronostico[];
}

export function urlPronostico(centro: Coordenadas) {
  const { lat, lon } = redondear(centro);
  const parametros = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: 'temperature_2m,apparent_temperature,weather_code,is_day',
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone: 'auto',
    forecast_days: String(DIAS_PRONOSTICO),
  });
  return `${PRONOSTICO}?${parametros.toString()}`;
}

/** Los `ANIOS_HISTORICO` años calendario completos anteriores a `ahora`. */
export function urlHistorico(centro: Coordenadas, ahora: Date) {
  const { lat, lon } = redondear(centro);
  const ultimo = ahora.getUTCFullYear() - 1;
  const parametros = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    start_date: `${ultimo - ANIOS_HISTORICO + 1}-01-01`,
    end_date: `${ultimo}-12-31`,
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum',
    timezone: 'auto',
  });
  return `${HISTORICO}?${parametros.toString()}`;
}

const numero = (valor: unknown) =>
  typeof valor === 'number' && Number.isFinite(valor) ? valor : null;
const lista = (valor: unknown): unknown[] =>
  Array.isArray(valor) ? valor : [];
const objeto = (valor: unknown): Record<string, unknown> =>
  valor && typeof valor === 'object' ? (valor as Record<string, unknown>) : {};

function actual(crudo: Record<string, unknown>): ClimaActual | null {
  const temperatura = numero(crudo.temperature_2m);
  const codigo = numero(crudo.weather_code);
  if (temperatura === null || codigo === null || typeof crudo.time !== 'string')
    return null;
  return {
    hora: crudo.time,
    temperatura,
    sensacion: numero(crudo.apparent_temperature),
    codigo,
    esDeDia: crudo.is_day !== 0,
  };
}

export function interpretarPronostico(respuesta: unknown): Pronostico {
  const cuerpo = objeto(respuesta);
  const diario = objeto(cuerpo.daily);
  const maximas = lista(diario.temperature_2m_max);
  const minimas = lista(diario.temperature_2m_min);
  const codigos = lista(diario.weather_code);
  const lluvias = lista(diario.precipitation_probability_max);
  const dias = lista(diario.time).flatMap((fecha, i) => {
    const [maxima, minima, codigo] = [maximas[i], minimas[i], codigos[i]].map(
      numero,
    );
    if (
      typeof fecha !== 'string' ||
      maxima === null ||
      minima === null ||
      codigo === null
    )
      return [];
    return [
      { fecha, codigo, maxima, minima, probabilidadLluvia: numero(lluvias[i]) },
    ];
  });
  return {
    zonaHoraria: typeof cuerpo.timezone === 'string' ? cuerpo.timezone : null,
    actual: actual(objeto(cuerpo.current)),
    dias,
  };
}

export function interpretarHistorico(respuesta: unknown): DiaHistorico[] {
  const diario = objeto(objeto(respuesta).daily);
  const maximas = lista(diario.temperature_2m_max);
  const minimas = lista(diario.temperature_2m_min);
  const lluvias = lista(diario.precipitation_sum);
  return lista(diario.time).flatMap((fecha, i) =>
    typeof fecha === 'string'
      ? [
          {
            fecha,
            maxima: numero(maximas[i]),
            minima: numero(minimas[i]),
            lluvia: numero(lluvias[i]),
          },
        ]
      : [],
  );
}
