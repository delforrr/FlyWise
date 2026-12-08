import { FalloOag } from '../aplicacion/alcance-oag.js';

export class FalloTransitorioOag extends FalloOag {
  constructor(
    mensaje: string,
    readonly reintentarDesde?: number,
    causa?: unknown,
    tipo: 'CUOTA' | 'FUENTE_NO_DISPONIBLE' = 'FUENTE_NO_DISPONIBLE',
  ) {
    super(mensaje, { cause: causa, causa: tipo });
  }
}

export class CredencialOagRechazada extends FalloOag {
  constructor(mensaje: string) {
    super(mensaje, { causa: 'FUENTE_NO_DISPONIBLE' });
  }
}

/** Tipo y código de la cadena de causas; omite mensajes, que pueden citar la URL. */
export function describirCausaOag(error: Error) {
  const partes: string[] = [];
  for (
    let causa = error.cause;
    causa instanceof Error && partes.length < 3;
    causa = causa.cause
  ) {
    const { code } = causa as { code?: unknown };
    partes.push(
      typeof code === 'string' ? `${causa.name} (${code})` : causa.name,
    );
  }
  return partes.join(' <- ');
}
