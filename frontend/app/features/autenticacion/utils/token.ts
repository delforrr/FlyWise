/**
 * Indica si un JWT todavía no venció según su `exp`. No verifica la firma: solo evita
 * usar un token vencido; el backend sigue siendo quien lo valida.
 */
export function tokenVigente(token: string | null, ahora = Date.now()): boolean {
  const payload = token?.split('.')[1];
  if (!payload) return false;
  try {
    const { exp } = JSON.parse(atob(payload.replaceAll('-', '+').replaceAll('_', '/'))) as { exp?: unknown };
    return typeof exp === 'number' && exp * 1000 > ahora;
  } catch {
    return false;
  }
}
