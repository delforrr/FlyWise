/** Presentación de países a partir del código ISO 3166-1 alfa-2 que manda el backend. */

const nombresPais = new Intl.DisplayNames(['es'], { type: 'region' });

/** Nombre del país en español, o `respaldo` (el del catálogo) si el código no sirve. */
export function nombrePais(iso2: string | null | undefined, respaldo: string): string {
  const codigo = iso2?.trim().toUpperCase() ?? '';
  if (!/^[A-Z]{2}$/.test(codigo)) return respaldo;
  try {
    const nombre = nombresPais.of(codigo);
    return nombre && nombre !== codigo ? nombre : respaldo;
  } catch {
    return respaldo;
  }
}

/** Códigos cuyo ícono en flagpack tiene otro nombre («gb» es la bandera de Inglaterra). */
const ALIAS_FLAGPACK: Record<string, string> = { GB: 'gb-ukm', UK: 'gb-ukm', BQ: 'bq-bo', AN: 'cw' };

/**
 * Códigos válidos para Intl sin bandera en flagpack: regiones especiales, de prueba o
 * retirados. `paises.spec.ts` comprueba que todo el resto tenga su ícono.
 */
export const SIN_BANDERA = new Set([
  'AC', 'BU', 'CP', 'CQ', 'CS', 'DD', 'DG', 'DY', 'EA', 'EU', 'EZ', 'FX', 'HV', 'IC', 'NH',
  'QO', 'RH', 'SU', 'TA', 'TP', 'UN', 'VD', 'XA', 'XB', 'XK', 'YD', 'YU', 'ZR', 'ZZ',
]);

/** Ícono de la bandera (`i-flagpack-xx`), o null si el código no tiene una. */
export function iconoBandera(iso2: string | null | undefined): string | null {
  const codigo = iso2?.trim().toUpperCase() ?? '';
  if (!/^[A-Z]{2}$/.test(codigo) || SIN_BANDERA.has(codigo)) return null;
  return `i-flagpack-${ALIAS_FLAGPACK[codigo] ?? codigo.toLowerCase()}`;
}
