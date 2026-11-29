/**
 * Mes calendario con formato "AAAA-MM" (por ejemplo, "2026-09"), tal como lo intercambian
 * la API y los selectores de mes. En los filtros, el valor vacío delega el mes al backend.
 *
 * Es un alias de `string` y no la plantilla literal `${number}-${number}`: los valores llegan
 * de la API, de la URL y de los formularios, y una plantilla exigiría casts en cada borde sin
 * validar realmente el formato.
 */
export type Periodo = string
