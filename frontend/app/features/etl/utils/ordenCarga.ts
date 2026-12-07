import type { ProcesoEtl, TargetEntity } from '../types/etl';

/** Cada catálogo necesita que los anteriores ya estén cargados. */
export const ORDEN_CARGA: readonly TargetEntity[] = ['paises', 'aeropuertos', 'aerolineas', 'rutas'];

/** Pasos del orden que no tienen ningún servicio activo. */
export function pasosPausados(procesos: readonly ProcesoEtl[]): TargetEntity[] {
  return ORDEN_CARGA.filter(entidad => {
    const delPaso = procesos.filter(p => p.entidadDestino === entidad);
    return delPaso.length > 0 && delPaso.every(p => p.pausado);
  });
}
