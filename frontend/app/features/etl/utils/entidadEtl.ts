import type { BadgeProps } from '@nuxt/ui';
import type { TargetEntity } from '../types/etl';

/** Cómo se nombra y distingue cada entidad destino de un servicio ETL en tablas y filtros. */
export const PRESENTACION_ENTIDAD: Record<TargetEntity, { etiqueta: string; icono: string; color: BadgeProps['color'] }> = {
  aeropuertos: { etiqueta: 'Aeropuertos', icono: 'i-lucide-map-pin', color: 'primary' },
  rutas: { etiqueta: 'Rutas', icono: 'i-lucide-route', color: 'info' },
  paises: { etiqueta: 'Países', icono: 'i-lucide-flag', color: 'secondary' },
  aerolineas: { etiqueta: 'Aerolíneas', icono: 'i-lucide-plane', color: 'secondary' },
  otp_metrics: { etiqueta: 'Puntualidad', icono: 'i-lucide-timer', color: 'secondary' },
};

/** Opciones del filtro por entidad, con «Todas» primero. */
export const FILTRO_ENTIDADES = [
  { label: 'Todas', value: 'all' },
  ...Object.entries(PRESENTACION_ENTIDAD).map(([value, { etiqueta }]) => ({ label: etiqueta, value })),
];

/** Fuentes de ejecución que no son una entidad de catálogo. */
const ETIQUETA_FUENTE: Record<string, string> = {
  ANAC: 'ANAC Argentina',
  BTS: 'BTS TranStats',
  OAG: 'OAG',
  EUROCONTROL: 'EUROCONTROL',
};

/**
 * Nombre visible de la `fuente` de una ejecución: los servicios de catálogo registran su
 * entidad destino (p. ej. `aeropuertos`) y los demás, su proveedor (`ANAC`, `BTS`…).
 */
export function etiquetaFuente(fuente: string): string {
  return ETIQUETA_FUENTE[fuente] ?? PRESENTACION_ENTIDAD[fuente as TargetEntity]?.etiqueta ?? fuente;
}
