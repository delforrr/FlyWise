import type { Coordenadas } from '../types/geo';

/** Formatos de presentación compartidos; la UI está en español rioplatense. */
const LOCALE = 'es-AR';
const ZONA_ARGENTINA = 'America/Argentina/Buenos_Aires';

const fechaMedia = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeZone: ZONA_ARGENTINA });

/** Fecha en hora de Argentina (p. ej. «1 oct 2026»); «—» si no hay fecha o no es válida. */
export function formatearFecha(iso?: string | null): string {
  const fecha = iso ? new Date(iso) : null;
  // Intl lanza RangeError con una fecha inválida: un dato externo mal formado no rompe la página.
  return fecha && !Number.isNaN(fecha.getTime()) ? fechaMedia.format(fecha) : '—';
}

const fechaHora = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'short', timeStyle: 'short', timeZone: ZONA_ARGENTINA });

/** Fecha y hora de Argentina (p. ej. «1/10/26, 09:30»); «—» si no hay fecha o no es válida. */
export function formatearFechaHora(iso?: string | null): string {
  const fecha = iso ? new Date(iso) : null;
  return fecha && !Number.isNaN(fecha.getTime()) ? fechaHora.format(fecha) : '—';
}

const numero = new Intl.NumberFormat(LOCALE);

/** Cantidad con separador de miles; «Sin dato» si el backend no la informa. */
export function formatearCantidad(valor: number | null | undefined): string {
  return valor == null ? 'Sin dato' : numero.format(valor);
}

const porcentaje1 = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** «79,5 %» (espacio duro para que no se corte la línea). */
export function formatearPorcentaje(valor: number): string {
  return `${porcentaje1.format(valor)}\u00a0%`;
}

const tamano = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });
const UNIDADES = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

/** «1,5 GB»: tamaño en bytes con la unidad binaria más cómoda de leer. */
export function formatearTamano(bytes: number): string {
  const exponente = Math.min(UNIDADES.length - 1, Math.max(0, Math.floor(Math.log2(Math.max(bytes, 1)) / 10)));
  return `${tamano.format(bytes / 1024 ** exponente)}\u00a0${UNIDADES[exponente]}`;
}

const kilometros = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });

/** «10.087 km»: la distancia de una ruta no necesita decimales. */
export function formatearDistancia(km: number): string {
  return `${kilometros.format(km)} km`;
}

/** Latitud y longitud con su hemisferio (p. ej. «34.82°S», «58.54°W») a partir de [lon, lat] (WGS 84). */
export function partesCoordenadas([longitud, latitud]: Coordenadas, decimales = 2) {
  const grados = (valor: number, positivo: string, negativo: string) =>
    `${Math.abs(valor).toFixed(decimales)}°${valor >= 0 ? positivo : negativo}`;
  return { latitud: grados(latitud, 'N', 'S'), longitud: grados(longitud, 'E', 'W') };
}

/** «34.82°S, 58.54°W»; «--» si no hay coordenadas. */
export function formatearCoordenadas(coordenadas: Coordenadas | null | undefined, decimales = 2): string {
  if (!coordenadas) return '--';
  const { latitud, longitud } = partesCoordenadas(coordenadas, decimales);
  return `${latitud}, ${longitud}`;
}
