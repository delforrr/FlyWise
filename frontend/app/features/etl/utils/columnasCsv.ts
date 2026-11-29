/** Bytes que se leen de un archivo de ejemplo: alcanzan para la primera fila sin cargar el archivo entero. */
export const BYTES_MUESTRA = 64 * 1024;

/** Separa una línea CSV respetando comillas dobles (`""` es una comilla escapada). */
function campos(linea: string, separador: string) {
  const resultado: string[] = [];
  let actual = '';
  let entreComillas = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (entreComillas) {
      if (c === '"' && linea[i + 1] === '"') { actual += '"'; i++; }
      else if (c === '"') entreComillas = false;
      else actual += c;
    } else if (c === '"') entreComillas = true;
    else if (linea.startsWith(separador, i)) { resultado.push(actual); actual = ''; i += separador.length - 1; }
    else actual += c;
  }
  resultado.push(actual);
  return resultado;
}

/** Marca de orden de bytes que Excel antepone a los CSV en UTF-8. */
const BOM = String.fromCharCode(0xfeff);

/**
 * Columnas que el servidor verá en la primera fila. Con cabecera son sus nombres;
 * sin cabecera, csv-parser numera las columnas desde 0.
 */
export function detectarColumnas(texto: string, separador = ',', conCabecera = true) {
  const sinBom = texto.startsWith(BOM) ? texto.slice(1) : texto;
  const primera = sinBom.split(/\r?\n/).find(linea => linea.trim() !== '');
  if (!primera) return [];
  const valores = campos(primera, separador || ',');
  return conCabecera ? valores.map(v => v.trim()).filter(Boolean) : valores.map((_, i) => String(i));
}

/** Lee solo el comienzo del archivo en el navegador; nada se envía al servidor. */
export async function columnasDeArchivo(archivo: Blob, separador?: string, conCabecera?: boolean) {
  return detectarColumnas(await archivo.slice(0, BYTES_MUESTRA).text(), separador, conCabecera);
}
