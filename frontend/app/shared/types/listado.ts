import type { ButtonProps } from '@nuxt/ui';

/** Lo que muestra un listado sin filas: título, explicación y acciones para salir del vacío. */
export interface EstadoVacio {
  titulo: string;
  descripcion?: string;
  icono?: string;
  acciones?: ButtonProps[];
}
