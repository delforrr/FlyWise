import type { Rol } from '../../autenticacion/types/sesion';

export const ETIQUETA_ROL: Record<Rol, string> = { ADMIN: 'Administrador', OPERATOR: 'Operador' };

/** Solo un ADMIN abre el formulario de cuentas y puede asignar cualquiera de los dos roles. */
export const OPCIONES_ROL = [
  { label: ETIQUETA_ROL.OPERATOR, value: 'OPERATOR' },
  { label: ETIQUETA_ROL.ADMIN, value: 'ADMIN' },
] as const satisfies readonly { label: string; value: Rol }[];

export type FiltroRol = Rol | 'all';

export const FILTROS_ROL = [
  { label: 'Todos los roles', value: 'all' },
  { label: 'Administradores', value: 'ADMIN' },
  { label: 'Operadores', value: 'OPERATOR' },
] as const satisfies readonly { label: string; value: FiltroRol }[];
