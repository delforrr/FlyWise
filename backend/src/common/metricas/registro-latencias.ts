/** Token del puerto que guarda las muestras de latencia de la API. */
export const REGISTRO_LATENCIAS = Symbol('REGISTRO_LATENCIAS');

/**
 * Puerto de escritura de latencias por endpoint. `registrar` no espera ni falla:
 * medir no puede degradar ni romper la petición que se mide.
 */
export interface RegistroLatencias {
  /** `clave` es la ruta plantilla (`GET /api/rutas/:id`), nunca la URL con ids. */
  registrar(clave: string, milisegundos: number): void;
}
