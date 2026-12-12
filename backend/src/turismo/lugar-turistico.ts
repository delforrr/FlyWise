import { ConflictException, NotFoundException } from '@nestjs/common';
import type { CiudadWikidata } from './adaptador/wikidata.js';
import type { LugarBuscado } from './adaptador/wikivoyage.js';
import type { DestinosRepository } from './destinos.repository.js';
import { type AeropuertoCiudad, resolverCiudad } from './dominio/destino.js';

/** Aeropuertos de la ciudad del código, el principal primero; 404 o 409 si no se resuelve. */
export async function aeropuertosDeCiudad(
  repository: Pick<DestinosRepository, 'aeropuertosDeCiudad'>,
  iata: string,
): Promise<AeropuertoCiudad[]> {
  const resuelta = resolverCiudad(await repository.aeropuertosDeCiudad(iata));
  if (resuelta.tipo === 'ambigua')
    throw new ConflictException(
      `El código ${iata} corresponde a más de un aeropuerto`,
    );
  if (resuelta.tipo === 'inexistente')
    throw new NotFoundException(`Aeropuerto con código ${iata} no encontrado`);
  return resuelta.aeropuertos;
}

const nombresPaisEn = new Intl.DisplayNames(['en'], { type: 'region' });

function paisEnIngles(iso2: string | null) {
  try {
    return iso2 ? (nombresPaisEn.of(iso2.toUpperCase()) ?? null) : null;
  } catch {
    return null;
  }
}

/** Lo que la guía necesita para encontrar el artículo de la ciudad. */
export function lugarDeGuia(
  principal: AeropuertoCiudad,
  wikidata: CiudadWikidata | null,
): LugarBuscado {
  return {
    ciudad: principal.ciudad,
    paisEs: principal.pais,
    paisEn: paisEnIngles(principal.codigoIsoPais),
    // Con Wikidata se usan sus enlaces exactos (o se sabe que no hay artículo).
    ...(wikidata && { articulos: wikidata.articulos }),
  };
}
