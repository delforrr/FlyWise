const mesLargo = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const mesCorto = new Intl.DateTimeFormat('es-AR', { month: 'short', timeZone: 'UTC' });

const fecha = (periodo: string) => new Date(`${periodo}-01T00:00:00Z`);

/** "2026-09" → "Septiembre de 2026". */
export function nombreMes(periodo: string) {
  const texto = mesLargo.format(fecha(periodo));
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** "2026-09" → "sept". */
export function nombreMesCorto(periodo: string) {
  return mesCorto.format(fecha(periodo)).replace('.', '');
}
