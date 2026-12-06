/** Qué hosts y qué secretos puede usar una fuente HTTP configurada. */
export abstract class PoliticaFuentes {
  abstract readonly hostsPermitidos: readonly string[];
  /** Secreto de una referencia autorizada; `undefined` si no lo está o no existe. */
  abstract credencial(referencia: string): string | undefined;
}

const HOSTS_POR_DEFECTO = 'raw.githubusercontent.com,davidmegginson.github.io';

function lista(valor: string) {
  return valor
    .split(',')
    .map((entrada) => entrada.trim())
    .filter(Boolean);
}

/** Política de las fuentes que configura un administrador, a partir de `ETL_ALLOWED_*`. */
export function crearPoliticaFuentes(
  leer: (nombre: string) => string | undefined,
): PoliticaFuentes {
  return {
    get hostsPermitidos() {
      return lista(leer('ETL_ALLOWED_HOSTS') ?? HOSTS_POR_DEFECTO);
    },
    credencial(referencia) {
      return lista(leer('ETL_ALLOWED_CREDENTIAL_REFS') ?? '').includes(
        referencia,
      )
        ? leer(referencia)
        : undefined;
    },
  };
}

/** Política de las fuentes fijas del código: hosts conocidos y sin credenciales. */
export function soloHosts(...hosts: string[]): PoliticaFuentes {
  return { hostsPermitidos: hosts, credencial: () => undefined };
}
