import type { AuthResponse, LoginCredentials, Usuario } from '../types/sesion';

/**
 * Fetch inyectable: en SSR la sesión se lee con `useRequestFetch()` para reenviar la cookie
 * de renovación; en el cliente y en las pruebas basta `$fetch` o un stub.
 */
export type AuthFetch = <T>(url: string, options?: {
  method?: 'GET' | 'POST';
  body?: LoginCredentials;
  headers?: Record<string, string>;
}) => Promise<T>;

// El backend rechaza las rutas de sesión sin esta cabecera (protección de origen de la cookie de renovación).
const SESION = { 'X-FlyWise-Session': '1' };
const bearer = (token: string | null): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {});

export const authService = {
  login(credentials: LoginCredentials, fetcher: AuthFetch = $fetch) {
    return fetcher<AuthResponse>('/api/autenticacion/iniciar-sesion', { method: 'POST', body: credentials, headers: SESION });
  },
  refresh(fetcher: AuthFetch = $fetch) {
    return fetcher<AuthResponse>('/api/autenticacion/renovar', { method: 'POST', headers: SESION });
  },
  getSession(fetcher: AuthFetch = $fetch) {
    return fetcher<Usuario>('/api/autenticacion/sesion', { method: 'GET', headers: SESION });
  },
  logout(token: string | null, fetcher: AuthFetch = $fetch) {
    return fetcher('/api/autenticacion/cerrar-sesion', { method: 'POST', headers: { ...SESION, ...bearer(token) } });
  },
  /** Perfil de la cuenta autenticada; quien lo consume valida su forma. */
  getProfile(token: string | null, fetcher: AuthFetch = $fetch) {
    return fetcher<unknown>('/api/autenticacion/perfil', { headers: bearer(token) });
  },
};
