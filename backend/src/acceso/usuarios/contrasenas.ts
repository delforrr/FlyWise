import * as bcrypt from 'bcrypt';

/**
 * Costo de bcrypt (2^12 rondas, ~250 ms por hash): la recomendación actual para
 * contraseñas (RNF-03). Los hashes con un costo menor se renuevan al iniciar sesión.
 */
export const COSTO_HASH = 12;

export const hashearContrasena = (contrasena: string) =>
  bcrypt.hash(contrasena, COSTO_HASH);

export const requiereRehash = (hash: string) =>
  bcrypt.getRounds(hash) < COSTO_HASH;

let hashFicticio: Promise<string> | undefined;

/**
 * Compara contra un hash descartable para que un correo inexistente tarde lo mismo
 * que una contraseña incorrecta y el tiempo de respuesta no revele qué cuentas existen.
 */
export async function compararSinCuenta(contrasena: string): Promise<false> {
  hashFicticio ??= hashearContrasena('cuenta-inexistente');
  await bcrypt.compare(contrasena, await hashFicticio);
  return false;
}
