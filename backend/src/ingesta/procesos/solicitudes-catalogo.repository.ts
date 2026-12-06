import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';
import { mesCalendarioAnterior } from '../../operaciones/dominio/periodos.js';
import type { PipelineConfiguration } from '../aplicacion/configuracion-proceso.js';
import { EjecucionesRepository } from '../ejecuciones/ejecuciones.repository.js';
import { exigirServicioDisponible } from '../servicios/admision-operaciones.js';
import {
  coincideProgramacion,
  disparoNuevo,
  type DisparoServicio,
} from '../servicios/programacion-servicio.js';
import { ServiciosRepository } from './servicios.repository.js';

/** Ejecución de catálogo recién solicitada, a la espera de que la cola la tome. */
export interface EjecucionPendiente {
  id: string;
  servicioId: string;
  solicitanteId?: string;
  instantaneaConfiguracion: PipelineConfiguration;
  estado: 'pending';
  uriFuente: string;
}

/** Persistencia de las solicitudes de ejecución de servicios de catálogo. */
@Injectable()
export class SolicitudesCatalogoRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly servicios: ServiciosRepository,
    private readonly ejecuciones: EjecucionesRepository,
  ) {}

  buscarServicio(id: string) {
    return this.servicios.buscarCatalogo(id);
  }

  buscarEjecucion(id: string) {
    return this.ejecuciones.buscar(id);
  }

  async crear(datos: EjecucionPendiente) {
    await this.ejecuciones.crear(datos);
    return 1;
  }

  /**
   * Abre la transacción de un disparo programado: con el servicio bloqueado comprueba que la
   * programación siga vigente y que el disparo sea nuevo, y crea la ejecución. Devuelve cuántas
   * filas creó (0 si se descartó).
   */
  crearDisparada(datos: EjecucionPendiente, disparo: DisparoServicio) {
    return this.prisma.db.transaction(async (tx) => {
      const fila = await exigirServicioDisponible(tx, {
        id: datos.servicioId,
        actualizadoEn: disparo.revision,
      });
      if (
        !coincideProgramacion(fila, disparo) ||
        !(await disparoNuevo(tx, disparo.id))
      )
        return 0;
      // La clave única descarta un disparo concurrente del mismo cron.
      return tx.orm.public.Ejecucion.createAndCount(
        [
          {
            ...datos,
            claveDisparo: disparo.id,
            periodo: mesCalendarioAnterior(disparo.zonaHoraria),
          },
        ],
        { onConflict: 'skip' },
      );
    });
  }
}
