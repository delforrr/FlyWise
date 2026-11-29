/** Roles del backend; espeja `Rol` de Prisma. */
export const ROLES = ['ADMIN', 'OPERATOR'] as const;
export type Rol = (typeof ROLES)[number];

/** Cuenta con sesión iniciada, tal como la devuelve `/autenticacion`. */
export interface Usuario {
  id: string;
  correo: string;
  rol: Rol;
}

export interface AuthResponse {
  accessToken: string;
  user: Usuario;
}

export interface LoginCredentials {
  correo: string;
  password: string;
  remember?: boolean;
}
