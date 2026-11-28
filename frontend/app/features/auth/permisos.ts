import type { Usuario } from "../../services/authService";

export type Rol = NonNullable<Usuario["rol"]>;

export interface SeccionAdministracion {
  label: string;
  to: string;
  icon: string;
  roles: readonly Rol[];
  /** Las páginas ocultas siguen protegidas pero no aparecen en la navegación. */
  oculta?: boolean;
}

const SOLO_ADMIN: readonly Rol[] = ["ADMIN"];
const ADMIN_Y_OPERADOR: readonly Rol[] = ["ADMIN", "OPERATOR"];

// Espeja los @Roles del backend; la API sigue siendo la barrera real.
export const seccionesAdministracion: readonly SeccionAdministracion[] = [
  { label: "Monitoreo", to: "/admin", icon: "i-lucide-activity", roles: SOLO_ADMIN },
  { label: "Servicios", to: "/admin/servicios", icon: "i-lucide-server", roles: SOLO_ADMIN },
  { label: "Indicadores", to: "/admin/indicadores", icon: "i-lucide-chart-line", roles: SOLO_ADMIN },
  { label: "BTS mensual", to: "/admin/bts", icon: "i-lucide-database", roles: SOLO_ADMIN, oculta: true },
  { label: "Actividad ANAC", to: "/admin/actividad", icon: "i-lucide-database", roles: SOLO_ADMIN, oculta: true },
  { label: "Aeropuertos", to: "/admin/aeropuertos", icon: "i-lucide-map-pin", roles: ADMIN_Y_OPERADOR },
  { label: "Aerolíneas", to: "/admin/aerolineas", icon: "i-lucide-plane", roles: ADMIN_Y_OPERADOR },
  { label: "Países", to: "/admin/paises", icon: "i-lucide-flag", roles: ADMIN_Y_OPERADOR },
  { label: "Rutas y ofertas", to: "/admin/rutas", icon: "i-lucide-route", roles: ADMIN_Y_OPERADOR },
  { label: "Vuelos", to: "/admin/vuelos", icon: "i-lucide-plane-takeoff", roles: ADMIN_Y_OPERADOR },
  { label: "Usuarios", to: "/admin/usuarios", icon: "i-lucide-users", roles: SOLO_ADMIN },
];

function seccionDe(path: string) {
  const ruta = path.replace(/\/+$/, "") || "/";
  return [...seccionesAdministracion]
    .sort((a, b) => b.to.length - a.to.length)
    .find((s) => ruta === s.to || ruta.startsWith(`${s.to}/`));
}

/** Secciones que el rol puede ver en la navegación. */
export function navegacionPara(rol: Rol | undefined) {
  return seccionesAdministracion.filter((s) => !s.oculta && !!rol && s.roles.includes(rol));
}

/** Una ruta administrativa desconocida solo se permite a ADMIN. */
export function puedeAcceder(rol: Rol | undefined, path: string) {
  if (!rol) return false;
  const seccion = seccionDe(path);
  return seccion ? seccion.roles.includes(rol) : rol === "ADMIN";
}

/** Primera sección visible del rol, o `null` si la cuenta no tiene acceso al panel. */
export function inicioAdministracion(rol: Rol | undefined) {
  return navegacionPara(rol)[0]?.to ?? null;
}

export function esAdministrador(rol: Rol | undefined) {
  return rol === "ADMIN";
}
