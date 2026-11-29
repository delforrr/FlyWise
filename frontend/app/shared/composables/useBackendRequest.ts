import { useAuth } from '../../features/auth/composables/useAuth';
import type { BackendRequest, OpcionesSolicitud } from '../services/http';
import { mensajeError } from '../utils/errores';

/** Rutas que exigen sesión: un 401 intenta renovar el JWT antes de fallar. */
const requiereSesion = (path: string) => path.startsWith('/etl/') || path.startsWith('/administracion/');

/**
 * `BackendRequest` con la sesión de Nuxt. Las mutaciones fallidas avisan con un toast,
 * salvo que el consumidor presente el error por su cuenta (`notificarError: false`).
 */
export function useBackendRequest({ notificarError = true } = {}): BackendRequest {
  const auth = useAuth();
  const toast = useToast();
  return async <T>(path: string, options: OpcionesSolicitud = {}): Promise<T> => {
    const perform = (token: string | null) => $fetch<T>(`/api${path}`, {
      ...options,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    try {
      return requiereSesion(path) ? await auth.authenticatedRequest(perform) : await perform(auth.token.value);
    } catch (error) {
      if (notificarError && options.method && options.method !== 'GET') toast.add({ title: 'No se pudo completar la operación', description: mensajeError(error, 'Error del servidor'), color: 'error' });
      throw error;
    }
  };
}
