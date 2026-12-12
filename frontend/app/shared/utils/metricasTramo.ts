const porcentaje = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const minutos = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });

/** Como `textoCancelacion`, pero en palabras cuando no hubo ninguna. */
export const resumenCancelacion = (tasa: number | null) => (tasa === 0 ? 'Sin cancelaciones' : textoCancelacion(tasa));

/** "3,2 %" o "—" sin base; el valor ya viene calculado por el backend. */
export function textoPorcentaje(valor: number | null) {
  return valor === null ? '—' : `${porcentaje.format(valor)} %`;
}
export const textoCancelacion = textoPorcentaje;

/** "12 min" (demora) o "5 min antes" (adelanto); "—" sin base. */
export function textoDemora(demoraMin: number | null) {
  if (demoraMin === null) return '—';
  const redondeada = Math.round(demoraMin);
  return redondeada < 0 ? `${minutos.format(-redondeada)} min antes` : `${minutos.format(redondeada)} min`;
}

