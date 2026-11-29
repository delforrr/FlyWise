/** Formatos de presentación compartidos; la UI está en español rioplatense. */
const LOCALE = 'es-AR';
const ZONA_ARGENTINA = 'America/Argentina/Buenos_Aires';

const fechaMedia = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeZone: ZONA_ARGENTINA });

/** Fecha en hora de Argentina (p. ej. «1 oct 2026»); «—» si no hay fecha. */
export function formatearFecha(iso?: string | null): string {
  return iso ? fechaMedia.format(new Date(iso)) : '—';
}

const numero = new Intl.NumberFormat(LOCALE);

/** Cantidad con separador de miles; «Sin dato» si el backend no la informa. */
export function formatearCantidad(valor: number | null | undefined): string {
  return valor == null ? 'Sin dato' : numero.format(valor);
}
