import type { Periodo } from '../types/periodo';

/** Tres años: alcanza para recargar historia sin una lista inmanejable. */
const MESES_OFRECIDOS = 36;
const NOMBRE = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const primerDia = (periodo: Periodo, atras: number) => {
  const [anio = 0, mes = 1] = periodo.split('-').map(Number);
  return new Date(Date.UTC(anio, mes - 1 - atras, 1));
};

export const ultimoMesCerrado = (ahora = new Date()): Periodo =>
  primerDia(ahora.toISOString().slice(0, 7), 1).toISOString().slice(0, 7);

/** Opciones desde `max` hacia atrás, de la más reciente a la más antigua. */
export function mesesHasta(max: Periodo, cantidad = MESES_OFRECIDOS) {
  return Array.from({ length: cantidad }, (_, atras) => {
    const fecha = primerDia(max, atras);
    const nombre = NOMBRE.format(fecha);
    return { value: fecha.toISOString().slice(0, 7), label: nombre.charAt(0).toUpperCase() + nombre.slice(1) };
  });
}
