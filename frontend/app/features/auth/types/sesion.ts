/** Roles del backend; espeja `Rol` de Prisma. */
export const ROLES = ['ADMIN', 'OPERATOR'] as const;
export type Rol = (typeof ROLES)[number];

/** Cuenta de usuario (`UserDto`): sesión, perfil y administración de cuentas. */
export interface Usuario {
  id: string;
  correo: string;
  rol: Rol;
  /** ISO 8601; el login no lo incluye. */
  creadoEn?: string;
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
