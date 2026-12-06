/** Geometría de un sparkline de OTP-15 (0–100 %) en un lienzo `ancho` × `alto`. */
export interface GeometriaSparkline {
  /** Un trazo por tramo continuo: los meses sin dato cortan la línea en lugar de inventar valores. */
  trazos: string[]
  /** Meses con dato aislados (sin vecinos), que se dibujan como punto; el último ya lo marca `ultimo`. */
  puntosSueltos: { x: number; y: number }[]
  /** Altura de los umbrales de la leyenda (85 % y 60 %). */
  umbrales: { alto: number; medio: number }
  ultimo: { x: number; y: number; valor: number } | null
}

const redondear = (n: number) => Math.round(n * 10) / 10;

export function geometriaSparkline(valores: (number | null)[], ancho: number, alto: number): GeometriaSparkline {
  const paso = valores.length > 1 ? ancho / (valores.length - 1) : 0;
  const y = (valor: number) => redondear(alto - (Math.min(100, Math.max(0, valor)) / 100) * alto);
  const tramos: { x: number; y: number }[][] = [];
  let actual: { x: number; y: number }[] = [];
  valores.forEach((valor, i) => {
    if (valor === null) {
      if (actual.length) tramos.push(actual);
      actual = [];
      return;
    }
    actual.push({ x: redondear(i * paso), y: y(valor) });
  });
  if (actual.length) tramos.push(actual);
  const ultimoIndice = valores.findLastIndex((v) => v !== null);
  const ultimoValor = ultimoIndice >= 0 ? valores[ultimoIndice] : null;
  return {
    trazos: tramos.filter((t) => t.length > 1).map((t) => t.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ')),
    puntosSueltos: tramos
      .filter((t) => t.length === 1)
      .map((t) => t[0]!)
      .filter((p) => p.x !== redondear(ultimoIndice * paso)),
    umbrales: { alto: y(85), medio: y(60) },
    ultimo: ultimoValor == null ? null : { x: redondear(ultimoIndice * paso), y: y(ultimoValor), valor: ultimoValor },
  };
}
