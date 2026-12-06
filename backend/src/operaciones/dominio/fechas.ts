/** Indica si el texto es una fecha `AAAA-MM-DD` que existe en el calendario. */
export function esFechaIso(texto: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(texto) &&
    Number.isFinite(Date.parse(texto)) &&
    new Date(texto).toISOString().slice(0, 10) === texto
  );
}
