/** Periodo mensual `AAAA-MM`; el año 0000 no existe en las fechas de la base. */
export const PATRON_PERIODO = /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/;

/** Zona en la que se cierran los meses que publica el mapa. */
const ZONA_MAPA = 'America/Argentina/Buenos_Aires';

export function esPeriodo(texto: string) {
  return PATRON_PERIODO.test(texto);
}

export function diasDelMes(periodo: string) {
  const fin = new Date(`${periodo}-01T00:00:00Z`);
  fin.setUTCMonth(fin.getUTCMonth() + 1, 0);
  return fin.getUTCDate();
}

/** Meses ya terminados en la zona indicada, del más reciente al más antiguo. */
export function mesesCerrados(
  zonaHoraria: string,
  cantidad: number,
  ahora = new Date(),
) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: zonaHoraria,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(ahora);
  const anio = Number(partes.find(({ type }) => type === 'year')?.value);
  const mes = Number(partes.find(({ type }) => type === 'month')?.value);
  return Array.from({ length: cantidad }, (_, indice) =>
    new Date(Date.UTC(anio, mes - 2 - indice, 1)).toISOString().slice(0, 7),
  );
}

/** `cantidad` períodos consecutivos desde `desde` (incluido) hacia atrás. */
export function periodosHaciaAtras(desde: string, cantidad: number) {
  const [anio, mes] = desde.split('-').map(Number);
  return Array.from({ length: cantidad }, (_, indice) =>
    new Date(Date.UTC(anio, mes - 1 - indice, 1)).toISOString().slice(0, 7),
  );
}

export function mesCalendarioAnterior(zonaHoraria: string, ahora = new Date()) {
  return mesesCerrados(zonaHoraria, 1, ahora)[0];
}

export function periodosCerradosMapa() {
  return mesesCerrados(ZONA_MAPA, 12, new Date(Date.now()));
}

/**
 * Período (`AAAA-MM`) que representa a una fecha de viaje, que puede ser futura:
 * el mismo mes del año más reciente que tenga datos publicados. La estacionalidad
 * se conserva y el año se descarta. Sin datos de ese mes, null.
 */
export function periodoParaFecha(fecha: string, periodosDisponibles: string[]) {
  const mes = fecha.slice(5, 7);
  return (
    periodosDisponibles
      .filter((periodo) => periodo.slice(5, 7) === mes)
      .sort()
      .at(-1) ?? null
  );
}
