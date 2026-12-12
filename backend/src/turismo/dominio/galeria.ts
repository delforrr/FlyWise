/** Reglas de la galería de un destino: qué archivos se piden y cuáles se muestran. */

/** Fotos como máximo en la galería: una tira que se recorre sin cansar. */
export const FOTOS_GALERIA = 8;

export interface CandidataGaleria {
  /** Título normalizado del archivo en Commons (sin «File:»). */
  archivo: string;
  leyenda: string | null;
}

/** Título como lo normaliza MediaWiki: guiones bajos a espacios y la primera letra en mayúscula. */
export function tituloArchivo(archivo: string) {
  const conEspacios = archivo.replaceAll('_', ' ').trim();
  return conEspacios.charAt(0).toUpperCase() + conEspacios.slice(1);
}

/**
 * Archivos a consultar: los del artículo de la guía (con su leyenda) y la foto de Wikidata,
 * sin repetir y sin la portada (ya se ve arriba).
 */
export function candidatasGaleria({
  articulo,
  fotoWikidata,
  portada,
}: {
  articulo: { archivo: string; leyenda: string | null }[];
  fotoWikidata: string | null;
  portada: string | null;
}): CandidataGaleria[] {
  const excluidos = new Set(portada ? [tituloArchivo(portada)] : []);
  const todas = [
    ...articulo,
    ...(fotoWikidata ? [{ archivo: fotoWikidata, leyenda: null }] : []),
  ];
  return todas.flatMap(({ archivo, leyenda }) => {
    const titulo = tituloArchivo(archivo);
    if (!titulo || excluidos.has(titulo)) return [];
    excluidos.add(titulo);
    return [{ archivo: titulo, leyenda }];
  });
}

/** Fotos que Commons aceptó, en el orden del artículo, con su leyenda y hasta el máximo. */
export function armarGaleria<T>(
  candidatas: CandidataGaleria[],
  fotos: Record<string, T>,
): (T & { leyenda: string | null })[] {
  return candidatas
    .flatMap(({ archivo, leyenda }) =>
      fotos[archivo] ? [{ ...fotos[archivo], leyenda }] : [],
    )
    .slice(0, FOTOS_GALERIA);
}
