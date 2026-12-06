/** Filas a omitir para la página pedida; las páginas empiezan en 1. */
export function desplazamiento({
  pagina,
  limite,
}: {
  pagina: number;
  limite: number;
}) {
  return (pagina - 1) * limite;
}
