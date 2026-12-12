/** Un día observado; cualquier valor puede faltar en el reanálisis. */
export interface DiaHistorico {
  fecha: string;
  maxima: number | null;
  minima: number | null;
  lluvia: number | null;
}

/** Promedios de un mes (1 = enero) sobre los años observados. */
export interface MesClima {
  mes: number;
  maxima: number;
  minima: number;
  /** Lluvia total del mes, en mm, promediada entre los años. */
  lluvia: number;
}

/**
 * «Mejor época»: meses con máxima media entre 18 y 28 °C que no sean de los lluviosos.
 * Lluvioso es un mes con 50 mm o más y más de 1,5 veces la mediana anual: así una ciudad
 * pareja (París) no pierde la mitad del año y una seca (Dubái) no descarta su invierno
 * por 10 mm. Si ningún mes cumple (climas tropicales o polares) se recomiendan los tres
 * no lluviosos de máxima más cercana al rango.
 */
export const RANGO_AGRADABLE = { minima: 18, maxima: 28 } as const;
const LLUVIA_NOTABLE_MM = 50;
const FACTOR_LLUVIOSO = 1.5;
const MESES_SI_NINGUNO = 3;

export type CriterioEpoca = 'rango' | 'mas-templados';

const promedio = (valores: number[]) =>
  valores.reduce((total, v) => total + v, 0) / valores.length;
const unDecimal = (valor: number) => Math.round(valor * 10) / 10;

function mediana(valores: number[]) {
  const ordenados = [...valores].sort((a, b) => a - b);
  const medio = Math.floor(ordenados.length / 2);
  return ordenados.length % 2
    ? ordenados[medio]
    : (ordenados[medio - 1] + ordenados[medio]) / 2;
}

interface Acumulado {
  maximas: number[];
  minimas: number[];
  /** Lluvia total de cada año observado del mes. */
  lluviaPorAnio: Map<string, number>;
}

function acumular(dias: DiaHistorico[]) {
  const meses = new Map<number, Acumulado>();
  for (const { fecha, maxima, minima, lluvia } of dias) {
    const mes = Number(fecha.slice(5, 7));
    const actual = meses.get(mes) ?? {
      maximas: [],
      minimas: [],
      lluviaPorAnio: new Map<string, number>(),
    };
    if (maxima !== null) actual.maximas.push(maxima);
    if (minima !== null) actual.minimas.push(minima);
    if (lluvia !== null) {
      const anio = fecha.slice(0, 4);
      actual.lluviaPorAnio.set(
        anio,
        (actual.lluviaPorAnio.get(anio) ?? 0) + lluvia,
      );
    }
    meses.set(mes, actual);
  }
  return meses;
}

/** Los 12 meses en orden, o los que tengan datos de temperatura y lluvia. */
export function promediosMensuales(dias: DiaHistorico[]): MesClima[] {
  return [...acumular(dias).entries()]
    .filter(
      ([, a]) => a.maximas.length && a.minimas.length && a.lluviaPorAnio.size,
    )
    .map(([mes, a]) => ({
      mes,
      maxima: unDecimal(promedio(a.maximas)),
      minima: unDecimal(promedio(a.minimas)),
      lluvia: Math.round(promedio([...a.lluviaPorAnio.values()])),
    }))
    .sort((a, b) => a.mes - b.mes);
}

const distanciaAlRango = (maxima: number) =>
  Math.max(RANGO_AGRADABLE.minima - maxima, maxima - RANGO_AGRADABLE.maxima, 0);

export function mesesAgradables(meses: MesClima[]): {
  meses: number[];
  criterio: CriterioEpoca;
} {
  if (!meses.length) return { meses: [], criterio: 'rango' };
  const tope = FACTOR_LLUVIOSO * mediana(meses.map((m) => m.lluvia));
  const secos = meses.filter(
    (m) => m.lluvia < LLUVIA_NOTABLE_MM || m.lluvia <= tope,
  );
  const enRango = secos.filter((m) => distanciaAlRango(m.maxima) === 0);
  if (enRango.length)
    return { meses: enRango.map((m) => m.mes), criterio: 'rango' };
  const templados = [...secos]
    .sort((a, b) => distanciaAlRango(a.maxima) - distanciaAlRango(b.maxima))
    .slice(0, MESES_SI_NINGUNO)
    .map((m) => m.mes)
    .sort((a, b) => a - b);
  return { meses: templados, criterio: 'mas-templados' };
}
