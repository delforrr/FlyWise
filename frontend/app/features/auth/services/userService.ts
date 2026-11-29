import type { z } from 'zod';
import type { MetodoHttp } from '~/shared/services/http';
import { userSchema, type createUserSchema, type updateUserSchema } from '../schemas/userSchemas';
import type { Usuario } from '../types/sesion';

type Fetch = <T>(url: string, options: { method: MetodoHttp; body?: object; headers: Record<string, string> }) => Promise<T>;

/**
 * CRUD de cuentas. Cada operación recibe el JWT vigente para que `authenticatedRequest`
 * pueda reintentarla con un token renovado. Las respuestas se validan antes de llegar a la UI.
 */
export function createUserService(fetcher: Fetch = $fetch as Fetch) {
  const request = <T>(token: string | null, path = '', method: MetodoHttp = 'GET', body?: object) =>
    fetcher<T>(`/api/usuarios${path}`, { method, body, headers: { Authorization: `Bearer ${token}` } });

  return {
    async list(token: string | null): Promise<Usuario[]> {
      return userSchema.array().parse(await request<unknown>(token));
    },
    async create(token: string | null, body: z.output<typeof createUserSchema>): Promise<Usuario> {
      return userSchema.parse(await request<unknown>(token, '', 'POST', body));
    },
    async update(token: string | null, id: Usuario['id'], body: z.output<typeof updateUserSchema>): Promise<Usuario> {
      return userSchema.parse(await request<unknown>(token, `/${id}`, 'PATCH', body));
    },
    async remove(token: string | null, id: Usuario['id']): Promise<void> {
      await request<unknown>(token, `/${id}`, 'DELETE');
    },
  };
}

