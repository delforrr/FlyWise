/**
 * Vencimiento (`exp`) de un JWT Bearer ya verificado por JwtAuthGuard. Solo decodifica:
 * la firma la comprobó el guard. Devuelve null si el encabezado no trae un `exp` legible.
 */
export function vencimientoToken(
  autorizacion: string | undefined,
): Date | null {
  const token = autorizacion?.replace(/^Bearer\s+/i, '').trim();
  const carga = token?.split('.')[1];
  if (!carga) return null;
  try {
    const { exp } = JSON.parse(
      Buffer.from(carga, 'base64url').toString('utf8'),
    ) as { exp?: unknown };
    return typeof exp === 'number' && Number.isFinite(exp)
      ? new Date(exp * 1000)
      : null;
  } catch {
    return null;
  }
}
