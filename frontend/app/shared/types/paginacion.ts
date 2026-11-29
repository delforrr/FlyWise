/** Sobre de los listados paginados del backend. */
export interface Pagina<T> {
  datos: T[];
  total: number;
  pagina: number;
  limite: number;
}
