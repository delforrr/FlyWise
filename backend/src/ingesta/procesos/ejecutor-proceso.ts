import type { CreateInput } from '@prisma/orm-postgres/orm-client';
import type { Contract } from '../../infraestructura/postgres/generated/contract.d.js';
import type { ServicioAdmitido } from '../servicios/admision-operaciones.js';

/** Servicio que el sistema siembra al arrancar; el proveedor dueño aporta su definición. */
export type ServicioSistema = CreateInput<Contract, 'Servicio', 'public'> & {
  id: string;
};

/** Un intento de la cola sobre una ejecución de catálogo. */
export interface IntentoCatalogo {
  ejecucionId: string;
  dataset: string;
  /** Intentos que la ejecución ya había consumido al encolarla de nuevo. */
  intentoBase: number;
  /** Cuántas veces empezó este trabajo en la cola. */
  intentoEnCola: number;
  maximo: number;
}

/** Procesa las cargas de catálogo que llegan por la cola de procesos. */
export interface EjecutorCatalogo {
  procesar: (intento: IntentoCatalogo) => Promise<unknown>;
}

/** Proveedores que cargan operaciones (vuelos) y publican puntualidad. */
export const PROVEEDORES_OPERACIONES = ['OAG', 'BTS', 'ANAC_BRASIL'] as const;
export type ProveedorOperaciones = (typeof PROVEEDORES_OPERACIONES)[number];

/** Alcance configurado de un servicio de operaciones. */
export interface ConfiguracionOperaciones {
  proveedor: ProveedorOperaciones;
  periodo: string;
  origenId?: string;
  destinoId?: string;
  tramos?: { origenId: string; destinoId: string }[];
}

/** Población (ruta y aerolínea) cuyo cambio de fuente autoriza el administrador. */
export interface AutorizacionCambio {
  origenId: string;
  destinoId: string;
  aerolineaId: string;
}

export type EjecucionSolicitada = { ejecucionId: string };

/**
 * Cómo un proveedor de operaciones valida, admite y reintenta sus ejecuciones.
 * Cada proveedor registra el suyo: ingesta despacha sin conocerlos.
 */
export interface EjecutorOperaciones {
  readonly proveedor: ConfiguracionOperaciones['proveedor'];
  /** Rechaza con 400 una configuración que el proveedor no admite. */
  validar: (
    config: ConfiguracionOperaciones,
    opciones?: { esSistema?: boolean },
  ) => Promise<void> | void;
  admitir: (
    config: ConfiguracionOperaciones,
    solicitanteId: string | undefined,
    autorizadas: AutorizacionCambio[],
    servicio: ServicioAdmitido,
  ) => Promise<EjecucionSolicitada>;
  reintentar: (
    ejecucionId: string,
    solicitanteId: string,
  ) => Promise<EjecucionSolicitada>;
  /** Tramos a los que se limitan los cambios de fuente; null si abarca todos. */
  tramosEnCambios: (
    config: ConfiguracionOperaciones,
  ) => { origenId: string; destinoId: string }[] | null;
  /**
   * Mes que carga un disparo programado. Sin implementación, el último mes cerrado en la
   * zona del servicio; un proveedor que publica con demora devuelve su último mes publicado.
   */
  periodoProgramado?: (zonaHoraria: string) => Promise<string>;
  /**
   * Hasta cuándo el proveedor pidió no llamarlo por su cuota (ISO 8601); null si se puede ya.
   * Una carga en curso queda en espera hasta entonces y así se muestra.
   */
  esperaCuotaHasta?: () => Promise<string | null>;
  /** Carga de un mes completo, si el proveedor la ofrece. */
  readonly cargaMensual?: {
    cobertura: string;
    /** Último mes que la fuente ya publicó; null si no se pudo determinar. */
    ultimoPeriodo: () => Promise<string | null>;
    ejecutar: (
      periodo: string,
      solicitanteId: string,
    ) => Promise<EjecucionSolicitada>;
  };
  /** Carga de un tramo y un mes, si el proveedor la ofrece. */
  readonly cargaPorTramo?: (
    consulta: { periodo: string; origenId: string; destinoId: string },
    solicitanteId: string,
  ) => Promise<EjecucionSolicitada>;
}
