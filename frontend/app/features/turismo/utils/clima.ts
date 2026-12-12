/** Cómo se muestra un código de tiempo WMO (el que usa Open-Meteo). */
export interface PresentacionTiempo {
  icono: string;
  texto: string;
}

type Grupo = { codigos: number[]; texto: string; dia: string; noche?: string };

/** Agrupación de los códigos WMO 4677 que publica Open-Meteo, del más común al menos. */
const GRUPOS: Grupo[] = [
  { codigos: [0], texto: 'Despejado', dia: 'i-lucide-sun', noche: 'i-lucide-moon' },
  { codigos: [1], texto: 'Mayormente despejado', dia: 'i-lucide-sun', noche: 'i-lucide-moon' },
  { codigos: [2], texto: 'Parcialmente nublado', dia: 'i-lucide-cloud-sun', noche: 'i-lucide-cloud-moon' },
  { codigos: [3], texto: 'Nublado', dia: 'i-lucide-cloud' },
  { codigos: [45, 48], texto: 'Niebla', dia: 'i-lucide-cloud-fog' },
  { codigos: [51, 53, 55, 56, 57], texto: 'Llovizna', dia: 'i-lucide-cloud-drizzle' },
  { codigos: [61, 63, 66, 80, 81], texto: 'Lluvia', dia: 'i-lucide-cloud-rain' },
  { codigos: [65, 67, 82], texto: 'Lluvia fuerte', dia: 'i-lucide-cloud-rain-wind' },
  { codigos: [71, 73, 75, 77, 85, 86], texto: 'Nieve', dia: 'i-lucide-cloud-snow' },
  { codigos: [95, 96, 99], texto: 'Tormenta', dia: 'i-lucide-cloud-lightning' },
];

export function presentacionTiempo(codigo: number, esDeDia = true): PresentacionTiempo {
  const grupo = GRUPOS.find((g) => g.codigos.includes(codigo));
  if (!grupo) return { icono: 'i-lucide-thermometer', texto: 'Sin descripción' };
  return { icono: esDeDia ? grupo.dia : (grupo.noche ?? grupo.dia), texto: grupo.texto };
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export const nombreDelMes = (mes: number) => MESES[(mes - 1 + 12) % 12] ?? '';
export const inicialMes = (mes: number) => nombreDelMes(mes).charAt(0).toUpperCase();
export const abreviaturaMes = (mes: number) => nombreDelMes(mes).slice(0, 3);

/** Tramos de meses consecutivos, contando diciembre → enero como seguidos. */
function tramos(meses: number[]): number[][] {
  const unicos = [...new Set(meses)].sort((a, b) => a - b);
  const grupos: number[][] = [];
  for (const mes of unicos) {
    const ultimo = grupos.at(-1);
    if (ultimo && ultimo.at(-1) === mes - 1) ultimo.push(mes);
    else grupos.push([mes]);
  }
  const [primero] = grupos;
  const ultimo = grupos.at(-1);
  if (grupos.length > 1 && primero?.[0] === 1 && ultimo?.at(-1) === 12) {
    grupos[0] = [...ultimo, ...primero];
    grupos.pop();
  }
  return grupos;
}

/** «mayo a septiembre», «junio y agosto», «diciembre a febrero y julio». */
export function describirMeses(meses: number[]): string {
  const partes = tramos(meses).map((tramo) =>
    tramo.length === 1 ? nombreDelMes(tramo[0]!) : `${nombreDelMes(tramo[0]!)} a ${nombreDelMes(tramo.at(-1)!)}`);
  if (partes.length <= 1) return partes[0] ?? '';
  return `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`;
}

/** Día corto de una fecha local `YYYY-MM-DD`: «hoy» para la primera del pronóstico. */
export function diaCorto(fecha: string, esHoy: boolean): string {
  if (esHoy) return 'Hoy';
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const nombre = new Intl.DateTimeFormat('es', { weekday: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(anio!, mes! - 1, dia!)));
  return nombre.charAt(0).toUpperCase() + nombre.slice(1).replace('.', '');
}

export const grados = (valor: number) => `${Math.round(valor)}°`;
