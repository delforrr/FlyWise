import { Injectable } from '@nestjs/common';
import {
  alcanceOperaciones,
  configuracionDe,
  type AlcanceOperaciones,
} from '../../../ingesta/aplicacion/configuracion-proceso.js';
import { PROCESO_OAG_ID } from '../../../ingesta/servicios/servicios.constants.js';
import { serviciosDe } from '../../../ingesta/servicios/servicios.js';
import type { Transaction } from '../../../infraestructura/postgres/db.js';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';

/** Alcance y pausa del servicio OAG del sistema, el que usan las cargas sin servicio propio. */
export type ServicioSistemaOag = AlcanceOperaciones & { pausado: boolean };

/** Servicios OAG (el del sistema y los creados desde Servicios) y sus ejecuciones. */
@Injectable()
export class ServiciosOagRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Ids de cualquier servicio OAG: las ejecuciones se filtran por servicio, no por un texto de fuente. */
  idsServicios() {
    return serviciosDe(this.prisma.db, 'OAG');
  }

  async servicioSistema(): Promise<ServicioSistemaOag> {
    const fila = await this.prisma.models.Servicio.first({
      id: PROCESO_OAG_ID,
    });
    if (!fila) return { pausado: true, periodo: '' };
    const alcance = alcanceOperaciones(configuracionDe(fila).conexion);
    return { ...alcance, pausado: fila.pausado };
  }

  buscarServicio(id: string) {
    return this.prisma.models.Servicio.first({ id });
  }

  /** Ejecución de cualquier servicio OAG o null. */
  async buscarEjecucion(id: string) {
    const oag = await this.idsServicios();
    return this.prisma.models.Ejecucion.where({ id })
      .where((row) => row.servicioId.in(oag))
      .first();
  }

  /** Pausa el servicio dentro de la transacción del llamador (la del cierre de la ejecución). */
  pausar(tx: Transaction, id: string) {
    return tx.orm.public.Servicio.where({ id }).update({ pausado: true });
  }
}
