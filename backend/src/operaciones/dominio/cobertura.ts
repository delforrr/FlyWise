/**
 * Cuánto del mes de un tramo leyó la ejecución que lo publicó. Una fuente con cuota puede
 * cortar la lectura: lo publicado entonces describe solo una parte del mes.
 */
export type EstadoCobertura =
  | 'completo'
  | 'parcial'
  | 'sin-cuota'
  /** La fuente no informa el estado de los vuelos del tramo: no hay puntualidad. */
  | 'sin-datos';

export type CoberturaTramo = {
  origenId: string;
  destinoId: string;
  estado: EstadoCobertura;
  /** Filas leídas de la fuente. */
  filas: number;
  /** Filas que la fuente anunció para el mes; null si no lo informó. */
  filasEsperadas: number | null;
  /** Última fecha de vuelo leída (`AAAA-MM-DD`); null si no se leyó ninguna. */
  hasta: string | null;
};

const ESTADOS: readonly string[] = [
  'completo',
  'parcial',
  'sin-cuota',
  'sin-datos',
];

function esCobertura(valor: unknown): valor is CoberturaTramo {
  const fila = (valor ?? {}) as Record<string, unknown>;
  return (
    typeof fila.origenId === 'string' &&
    typeof fila.destinoId === 'string' &&
    typeof fila.estado === 'string' &&
    ESTADOS.includes(fila.estado) &&
    typeof fila.filas === 'number'
  );
}

/**
 * Coberturas por tramo que una ejecución guardó en su resultado (`{ tramos: [...] }`).
 * La columna es JSON sin forma garantizada: lo que no tiene la forma esperada se ignora.
 */
export function coberturasDe(resultado: unknown): CoberturaTramo[] {
  const tramos = (resultado as { tramos?: unknown } | null)?.tramos;
  if (!Array.isArray(tramos)) return [];
  return tramos.filter(esCobertura).map((tramo) => ({
    origenId: tramo.origenId,
    destinoId: tramo.destinoId,
    estado: tramo.estado,
    filas: tramo.filas,
    filasEsperadas:
      typeof tramo.filasEsperadas === 'number' ? tramo.filasEsperadas : null,
    hasta: typeof tramo.hasta === 'string' ? tramo.hasta : null,
  }));
}
