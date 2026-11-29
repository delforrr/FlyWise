import type { z } from 'zod';
import { userSchema, type createUserSchema, type ManagedUser, type updateUserSchema } from '../schemas/userSchemas';

type Metodo = 'GET' | 'POST' | 'PATCH' | 'DELETE';
type Fetch = <T>(url: string, options: { method: Metodo; body?: object; headers: Record<string, string> }) => Promise<T>;

/**
 * CRUD de cuentas. Cada operación recibe el JWT vigente para que `authenticatedRequest`
 * pueda reintentarla con un token renovado. Las respuestas se validan antes de llegar a la UI.
 */
export function createUserService(fetcher: Fetch = $fetch as Fetch) {
  const request = <T>(token: string | null, path = '', method: Metodo = 'GET', body?: object) =>
    fetcher<T>(`/api/usuarios${path}`, { method, body, headers: { Authorization: `Bearer ${token}` } });

  return {
    async list(token: string | null): Promise<ManagedUser[]> {
      return userSchema.array().parse(await request<unknown>(token));
    },
    async create(token: string | null, body: z.output<typeof createUserSchema>): Promise<ManagedUser> {
      return userSchema.parse(await request<unknown>(token, '', 'POST', body));
    },
    async update(token: string | null, id: ManagedUser['id'], body: z.output<typeof updateUserSchema>): Promise<ManagedUser> {
      return userSchema.parse(await request<unknown>(token, `/${id}`, 'PATCH', body));
    },
    async remove(token: string | null, id: ManagedUser['id']): Promise<void> {
      await request<unknown>(token, `/${id}`, 'DELETE');
    },
  };
}

