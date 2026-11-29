import type { Indicador, ProductoEurocontrol } from '../types/eurocontrol';

export const NOMBRE_PRODUCTO: Record<ProductoEurocontrol, string> = {
  network: 'Red europea',
  stakeholder: 'Países y aeropuertos',
};

export const OPCIONES_PRODUCTO = (Object.keys(NOMBRE_PRODUCTO) as ProductoEurocontrol[])
  .map(value => ({ label: NOMBRE_PRODUCTO[value], value }));

/** Opción que en los selectores representa "sin filtro" (el valor vacío no se puede elegir). */
export const TODOS = 'todos';

/** La red solo se publica a nivel red; los demás productos por país o aeropuerto. */
export function opcionesAmbito(producto: ProductoEurocontrol) {
  return [
    { label: 'Todos', value: TODOS },
    ...(producto === 'network'
      ? [{ label: 'Red', value: 'NETWORK' }]
      : [{ label: 'País', value: 'COUNTRY' }, { label: 'Aeropuerto', value: 'AIRPORT' }]),
  ];
}

/** El acumulado anual (Y2D) solo existe para países y aeropuertos. */
export function opcionesGranularidad(producto: ProductoEurocontrol) {
  return [
    { label: 'Todos', value: TODOS },
    { label: 'Diario (DY)', value: 'DY' },
    { label: 'Semana móvil (WK)', value: 'WK' },
    ...(producto === 'stakeholder' ? [{ label: 'Acumulado anual (Y2D)', value: 'Y2D' }] : []),
  ];
}

const porcentual = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Proporción publicada (0–1) como porcentaje con un decimal; «—» si falta. */
export function porcentaje(valor: number | null | undefined) {
  return valor == null ? '—' : `${porcentual.format(valor * 100)} %`;
}

/** Contador nativo; algunos productos lo publican con sufijo `_FLIGHTS`. */
export function contador(indicador: Indicador, clave: string) {
  return indicador.valores[clave] ?? indicador.valores[`${clave}_FLIGHTS`] ?? '—';
}
