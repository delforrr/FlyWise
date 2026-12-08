import { FalloOag } from './alcance-oag.js';

/**
 * Llamadas a OAG que la suscripción admite en su período de facturación. Es distinto del
 * ritmo (`CuotaOag`): el ritmo demora una llamada; el presupuesto agotado la impide.
 */
export interface PresupuestoOag {
  /** Reserva una llamada antes de enviarla; lanza `PresupuestoOagAgotado` si no queda ninguna. */
  reservar(): Promise<void>;
  /** OAG informó que la cuota se agotó: no se reserva nada más hasta la renovación. */
  agotar(): Promise<void>;
}

export class PresupuestoOagAgotado extends FalloOag {
  constructor() {
    super('Se agotaron las llamadas mensuales de OAG', { causa: 'CUOTA' });
  }
}

/** Consumo del período de facturación vigente, tal como lo muestra la administración. */
export interface ConsumoOag {
  /** Mes (`AAAA-MM`) en que empezó el período de facturación. */
  periodo: string;
  usadas: number;
  /** 0: sin límite configurado. */
  limite: number;
  restantes: number | null;
  /** Instante ISO en que se renueva el presupuesto. */
  renuevaEn: string;
}

/** Lo contratado: cuántas llamadas por período y qué día del mes se renueva. */
export interface PlanOag {
  /** 0: sin límite. */
  limite: number;
  /** Día del mes (UTC, 1 a 28) en que empieza cada período; 1: mes calendario. */
  diaRenovacion?: number;
}

/**
 * Período de facturación vigente (`AAAA-MM`, el mes en que empezó). Se asume UTC porque
 * OAG no informa otra zona. Si la renovación real difiere, el administrador corrige el
 * consumo a mano.
 */
export function periodoFacturacionOag(ahora: Date, diaRenovacion = 1) {
  const inicio = new Date(
    Date.UTC(
      ahora.getUTCFullYear(),
      ahora.getUTCMonth() - (ahora.getUTCDate() < diaRenovacion ? 1 : 0),
    ),
  );
  return inicio.toISOString().slice(0, 7);
}

export function renovacionOag(periodo: string, diaRenovacion = 1) {
  const [anio, mes] = periodo.split('-').map(Number);
  return new Date(Date.UTC(anio, mes, diaRenovacion)).toISOString();
}

export function consumoOag(
  periodo: string,
  usadas: number,
  { limite, diaRenovacion }: PlanOag,
): ConsumoOag {
  return {
    periodo,
    usadas,
    limite,
    restantes: limite > 0 ? Math.max(0, limite - usadas) : null,
    renuevaEn: renovacionOag(periodo, diaRenovacion),
  };
}
