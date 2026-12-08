import {
  claveDirigida,
  compararPopularidad,
  rankingPorRegiones,
  sentidosDe,
  type ParPopular,
  type TramoDirigido,
} from '../dominio/popularidad-rutas.js';
import { countryContinent } from '../dominio/continentes.js';
import type { RutasGlobalesDto } from './dto/rutas-globales.dto.js';

/** Un arco del mapa: los extremos con que se muestra y sus sentidos con ruta. */
export interface ConexionElegible extends TramoDirigido {
  sentidos: TramoDirigido[];
}

type Extremo = ParPopular['a'];

const admiteExtremos: Record<
  Exclude<RutasGlobalesDto['mode'], 'global'>,
  (origen: Extremo, destino: Extremo, dto: RutasGlobalesDto) => boolean
> = {
  domestic: (origen, destino, { paisOrigenId }) =>
    origen.paisId === paisOrigenId && destino.paisId === paisOrigenId,
  paises: (origen, destino, { paisOrigenId, paisDestinoId }) =>
    origen.paisId === paisOrigenId && destino.paisId === paisDestinoId,
  continents: (origen, destino, { continenteOrigen, continenteDestino }) =>
    countryContinent(origen.codigoIso) === continenteOrigen &&
    countryContinent(destino.codigoIso) === continenteDestino,
};

/**
 * Cómo se muestra el par con el filtro pedido, o null si no entra. Entre países o
 * continentes importa el sentido: el origen mostrado es el del filtro y su ruta debe
 * existir; en los demás modos basta cualquier sentido.
 */
function orientar(
  par: ParPopular,
  dto: RutasGlobalesDto,
): ConexionElegible | null {
  const { a, b } = par;
  const sentidos = sentidosDe(par);
  const como = (origen: Extremo, destino: Extremo) => ({
    origenId: origen.id,
    destinoId: destino.id,
    sentidos,
  });
  if (dto.mode === 'global') return como(a, b);
  const admite = admiteExtremos[dto.mode];
  if (dto.mode === 'domestic') return admite(a, b, dto) ? como(a, b) : null;
  if (par.ida && admite(a, b, dto)) return como(a, b);
  return par.vuelta && admite(b, a, dto) ? como(b, a) : null;
}

/**
 * Conexiones que entran en el filtro, de la más a la menos popular. «Todo el mundo»
 * respeta además las proporciones por región y omite las rutas sin datos.
 */
export function conexionesPorPopularidad(
  pares: readonly ParPopular[],
  dto: RutasGlobalesDto,
  sinDatos: ReadonlySet<string>,
) {
  const ordenados =
    dto.mode === 'global'
      ? rankingPorRegiones(
          pares.filter((par) =>
            sentidosDe(par).some((t) => !sinDatos.has(claveDirigida(t))),
          ),
        )
      : [...pares].sort(compararPopularidad);
  return ordenados.flatMap((par) => orientar(par, dto) ?? []);
}
