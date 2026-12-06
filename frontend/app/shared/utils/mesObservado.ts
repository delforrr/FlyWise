import type { Periodo } from '~/shared/types/periodo';
const mesLargo = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const mesCorto = new Intl.DateTimeFormat('es-AR', { month: 'short', timeZone: 'UTC' });

const fecha = (periodo: Periodo) => new Date(`${periodo}-01T00:00:00Z`);

/** "2026-09" → "Septiembre de 2026". */
export function nombreMes(periodo: Periodo) {
  const texto = mesLargo.format(fecha(periodo));
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** "2026-09" → "sept". */
export function nombreMesCorto(periodo: Periodo) {
  return mesCorto.format(fecha(periodo)).replace('.', '');
}

/** "2027-03-15" → "15/03/2027". */
export function fechaDiaMesAnio(fechaIso: string) {
  const [anio, mes, dia] = fechaIso.split('-');
  return `${dia}/${mes}/${anio}`;
}
