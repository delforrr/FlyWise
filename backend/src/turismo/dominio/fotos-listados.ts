import { tituloArchivo } from './galeria.js';

/**
 * Listados por sección que llevan foto: los que se ven sin «Ver todos». Cinco secciones
 * por ocho entran en un solo pedido a Commons (50 archivos).
 */
export const LISTADOS_CON_FOTO = 8;

/** Lo que el dominio necesita de un listado para buscarle foto. */
export interface ListadoConFuenteDeFoto {
  /** Archivo de Commons que trae el listado (`image=`). */
  archivo?: string | null;
  /** Entidad de Wikidata del listado, cuya foto (P18) se usa si no trae archivo. */
  wikidata?: string | null;
}

interface Seccion<L> {
  listados: L[];
}

const visibles = <L>(seccion: Seccion<L>) =>
  seccion.listados.slice(0, LISTADOS_CON_FOTO);

/** Entidades de Wikidata a consultar: listados visibles sin `image=` y con entidad. */
export function entidadesSinArchivo(
  secciones: Seccion<ListadoConFuenteDeFoto>[],
): string[] {
  const ids = secciones
    .flatMap(visibles)
    .flatMap((l) => (!l.archivo && l.wikidata ? [l.wikidata] : []));
  return [...new Set(ids)];
}

function archivoDe(
  listado: ListadoConFuenteDeFoto,
  deEntidad: Record<string, string>,
): string | null {
  if (listado.archivo) return listado.archivo;
  return (listado.wikidata && deEntidad[listado.wikidata]) || null;
}

/** Archivos de Commons a resolver para los listados visibles, normalizados y sin repetir. */
export function archivosDeListados(
  secciones: Seccion<ListadoConFuenteDeFoto>[],
  deEntidad: Record<string, string>,
): string[] {
  const archivos = secciones
    .flatMap(visibles)
    .map((l) => archivoDe(l, deEntidad))
    .filter((a): a is string => a !== null)
    .map(tituloArchivo);
  return [...new Set(archivos)];
}

export type ConImagen<L, F> = Omit<L, 'archivo' | 'wikidata'> & {
  imagen: F | null;
};

/** Cada listado con su foto resuelta (o null), sin las claves que solo sirven para buscarla. */
export function listadosConFotos<L extends ListadoConFuenteDeFoto, F>(
  listados: L[],
  deEntidad: Record<string, string>,
  fotos: Record<string, F>,
): ConImagen<L, F>[] {
  return listados.map((listado, indice) => {
    const archivo =
      indice < LISTADOS_CON_FOTO ? archivoDe(listado, deEntidad) : null;
    const publico: Partial<L> = { ...listado };
    delete publico.archivo;
    delete publico.wikidata;
    return {
      ...(publico as Omit<L, 'archivo' | 'wikidata'>),
      imagen: archivo ? (fotos[tituloArchivo(archivo)] ?? null) : null,
    };
  });
}
