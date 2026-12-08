const porcentual = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });

/** Porcentaje ya calculado por el backend (0–100); «—» si falta. */
export const textoPuntualidad = (valor: number | null) => (valor === null ? '—' : `${porcentual.format(valor)} %`);
