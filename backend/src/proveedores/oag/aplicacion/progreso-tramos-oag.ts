import type {
  InformeTramoOag,
  ProgresoOag,
  TramoLeido,
  TramoOag,
} from './alcance-oag.js';

/** Avance de una carga OAG tramo por tramo, para seguirla desde la administración. */
export type ProgresoTramosOag = {
  tramos: InformeTramoOag[];
  paginas: number;
  filas: number;
  descartadas: number;
  repeticiones: number;
};

/** Informe de un tramo del que no se leyó ninguna página. */
export function informeSinLeer(
  tramo: TramoOag,
  estado: 'pendiente' | 'sin-cuota' | 'interrumpido',
): InformeTramoOag {
  return {
    origenId: tramo.origenId,
    destinoId: tramo.destinoId,
    origenCodigo: tramo.origenCodigo,
    destinoCodigo: tramo.destinoCodigo,
    estado,
    paginas: 0,
    paginasEsperadas: null,
    filas: 0,
    filasEsperadas: null,
    descartadas: 0,
    hasta: null,
    aerolineas: {},
  };
}

/** Algún tramo quedó sin leer entero, por cuota o por un fallo. */
export function cargaIncompleta(preparados: readonly TramoLeido[]) {
  return preparados.some(
    ({ informe }) =>
      !['completo', 'sin-datos', 'pendiente'].includes(informe.estado),
  );
}

/** Algún tramo se puede publicar, o se supo que no tiene datos: hay algo que guardar. */
export function hayQuePublicar(preparados: readonly TramoLeido[]) {
  return preparados.some(({ informe }) =>
    ['completo', 'parcial', 'sin-datos'].includes(informe.estado),
  );
}

/**
 * Avance de todos los tramos: los leídos con su informe, el actual con el suyo y el
 * resto pendiente, en el orden en que se cargan.
 */
export function progresoTramosOag(
  tramos: readonly TramoOag[],
  preparados: readonly TramoLeido[],
  progreso: ProgresoOag,
  actual?: InformeTramoOag,
): ProgresoTramosOag {
  return {
    tramos: tramos.map(
      (tramo, indice) =>
        preparados[indice]?.informe ??
        (indice === preparados.length && actual
          ? actual
          : informeSinLeer(tramo, 'pendiente')),
    ),
    paginas: progreso.paginas,
    filas: progreso.total,
    descartadas: progreso.descartadas,
    repeticiones: progreso.repeticiones ?? 0,
  };
}
