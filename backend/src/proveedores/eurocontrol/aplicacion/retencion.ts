export const INSTANTANEAS_RETENIDAS = 12;

/**
 * Instantáneas cuyas filas ya no se conservan: las que exceden las más recientes.
 * La vigente nunca se depura. `completas` va de la más reciente a la más antigua.
 */
export function instantaneasADepurar(
  completas: readonly string[],
  vigente: string | null,
  conservar = INSTANTANEAS_RETENIDAS,
) {
  return completas.slice(conservar).filter((id) => id !== vigente);
}
