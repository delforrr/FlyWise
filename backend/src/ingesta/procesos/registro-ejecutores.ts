import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type {
  EjecutorCatalogo,
  EjecutorOperaciones,
  ServicioSistema,
} from './ejecutor-proceso.js';

/**
 * Los proveedores se registran al crearse; ingesta los resuelve por nombre y
 * así agregar una fuente no modifica el despachador.
 */
@Injectable()
export class RegistroEjecutores {
  private readonly operaciones_ = new Map<string, EjecutorOperaciones>();
  private readonly servicios: ServicioSistema[] = [];
  private ejecutorCatalogo?: EjecutorCatalogo;

  registrarCatalogo(ejecutor: EjecutorCatalogo) {
    this.ejecutorCatalogo = ejecutor;
  }

  /** Ejecutor de catálogo; 503 si el módulo del proveedor no está cargado. */
  catalogo() {
    if (!this.ejecutorCatalogo)
      throw new ServiceUnavailableException('Catálogo no disponible');
    return this.ejecutorCatalogo;
  }

  registrarServicios(servicios: readonly ServicioSistema[]) {
    this.servicios.push(...servicios);
  }

  serviciosSistema(): readonly ServicioSistema[] {
    return this.servicios;
  }

  registrarOperaciones(ejecutor: EjecutorOperaciones) {
    this.operaciones_.set(ejecutor.proveedor, ejecutor);
  }

  /** Ejecutor del proveedor de operaciones; 400 si no existe. */
  operaciones(proveedor: string) {
    const ejecutor = this.operaciones_.get(proveedor);
    if (!ejecutor)
      throw new BadRequestException('Proveedor de operaciones inválido');
    return ejecutor;
  }

  buscarOperaciones(proveedor: string) {
    return this.operaciones_.get(proveedor);
  }

  cargaMensual() {
    const carga = [...this.operaciones_.values()].find(
      (e) => e.cargaMensual,
    )?.cargaMensual;
    if (!carga)
      throw new ServiceUnavailableException('Carga mensual no disponible');
    return carga;
  }

  cargaPorTramo() {
    const carga = [...this.operaciones_.values()].find(
      (e) => e.cargaPorTramo,
    )?.cargaPorTramo;
    if (!carga)
      throw new ServiceUnavailableException('Carga por tramo no disponible');
    return carga;
  }
}
