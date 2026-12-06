import { ejecutaWorker } from '../../config/rol.js';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import type { Job } from 'bullmq';
import type { TrabajoOag } from './cola-oag.js';
import { ProcesarOag } from './procesar-oag.service.js';
import { RecuperacionOag } from './recuperacion-oag.service.js';
import {
  SolicitudesOag,
  type SolicitudOag,
} from './solicitudes-oag.service.js';
import { ListadoOag } from './listado-oag.service.js';

/** Punto de entrada de OAG para el controlador, el procesador y el ejecutor registrado. */
@Injectable()
export class OagService implements OnModuleInit {
  constructor(
    private readonly solicitudes: SolicitudesOag,
    private readonly recuperacion: RecuperacionOag,
    private readonly procesamiento: ProcesarOag,
    private readonly listado: ListadoOag,
  ) {}

  onModuleInit() {
    // Siembra, programadores y recuperación son del worker: la API solo encola.
    if (!ejecutaWorker()) return;
    return this.recuperacion.iniciar();
  }

  recuperar() {
    return this.recuperacion.recuperar();
  }

  ejecutar(solicitanteId?: string, solicitud?: SolicitudOag) {
    return this.solicitudes.ejecutar(solicitanteId, solicitud);
  }

  ejecutarTramo(
    consulta: { origenId: string; destinoId: string; periodo: string },
    solicitanteId: string,
  ) {
    return this.solicitudes.ejecutarTramo(consulta, solicitanteId);
  }

  reintentar(id: string, solicitanteId?: string) {
    return this.solicitudes.reintentar(id, solicitanteId);
  }

  ejecuciones() {
    return this.listado.listar();
  }

  importar(trabajo: Job<TrabajoOag>) {
    return this.procesamiento.importar(trabajo);
  }
}
