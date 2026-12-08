import { OACI_POR_CODIGO_ANAC } from './aerodromos-argentina.js';

export interface VinculoAeropuerto {
  codigo: string;
  aeropuertoId: string;
}

export interface PuertoVinculacion {
  codigosPublicados(periodo: string): Promise<string[]>;
  /** Códigos que ya tienen aeropuerto o fueron rechazados: no se tocan. */
  codigosResueltos(codigos: string[]): Promise<Set<string>>;
  aeropuertosActivos(oaci: string[]): Promise<{ id: string; icao: string }[]>;
  vincular(vinculos: VinculoAeropuerto[]): Promise<void>;
}

/**
 * OACI que le corresponde a un código ANAC. Los de 4 letras ya son OACI; los
 * locales de 3 se traducen con el listado oficial y nunca se leen como IATA.
 */
export function candidatoOaci(codigo: string): string | null {
  if (/^[A-Z]{4}$/.test(codigo)) return codigo;
  return Object.hasOwn(OACI_POR_CODIGO_ANAC, codigo)
    ? OACI_POR_CODIGO_ANAC[codigo]
    : null;
}

/** Vincula los códigos pendientes del mes que tienen un único aeropuerto activo. */
export async function vincularAeropuertos(
  puerto: PuertoVinculacion,
  periodo: string,
) {
  const codigos = await puerto.codigosPublicados(periodo);
  const resueltos = await puerto.codigosResueltos(codigos);
  const candidatos = codigos.flatMap((codigo) => {
    const oaci = resueltos.has(codigo) ? null : candidatoOaci(codigo);
    return oaci ? [{ codigo, oaci }] : [];
  });
  if (!candidatos.length) return 0;
  const porOaci = new Map<string, string[]>();
  for (const { id, icao } of await puerto.aeropuertosActivos(
    candidatos.map((c) => c.oaci),
  ))
    porOaci.set(icao, [...(porOaci.get(icao) ?? []), id]);
  const vinculos = candidatos.flatMap(({ codigo, oaci }) => {
    const ids = porOaci.get(oaci);
    return ids?.length === 1 ? [{ codigo, aeropuertoId: ids[0] }] : [];
  });
  if (vinculos.length) await puerto.vincular(vinculos);
  return vinculos.length;
}
