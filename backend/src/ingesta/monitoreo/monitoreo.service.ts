import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  catchError,
  exhaustMap,
  from,
  map,
  of,
  share,
  timer,
  type Observable,
} from 'rxjs';
import { progresoEjecucion } from '../aplicacion/progreso-ejecucion.js';
import { HistorialEjecucionesRepository } from '../ejecuciones/historial-ejecuciones.repository.js';
import {
  LECTURA_COLAS,
  type ConteosCola,
  type LecturaColas,
} from './lectura-colas.js';
import { timestampToDate } from '../../infraestructura/postgres/timestamp.js';

export const INTERVALO_MONITOREO_MS = 2000;

export interface EjecucionActiva {
  id: string;
  servicioId: string;
  servicioNombre: string | null;
  proveedor: string | null;
  estado: string;
  periodo: string | null;
  intento: number;
  filasProcesadas: number;
  filasTotales: number;
  /** null si el total aún no se conoce (progreso indeterminado). */
  progresoPercent: number | null;
  iniciadoEn: Date | null;
}

export interface InstantaneaMonitoreo {
  generadoEn: string;
  colas: ConteosCola[];
  ejecuciones: EjecucionActiva[];
}

/** Evento SSE de Nest: `data` viaja serializado como JSON. */
export interface EventoMonitoreo {
  type: 'instantanea' | 'error';
  data: InstantaneaMonitoreo | { mensaje: string };
}

/** Estado en vivo de colas y ejecuciones. El % de avance sale de la base, no de los workers. */
@Injectable()
export class MonitoreoService {
  private readonly logger = new Logger(MonitoreoService.name);
  private flujoCompartido?: Observable<EventoMonitoreo>;

  constructor(
    @Inject(LECTURA_COLAS) private readonly colas: LecturaColas,
    private readonly ejecuciones: HistorialEjecucionesRepository,
  ) {}

  async instantanea(): Promise<InstantaneaMonitoreo> {
    const [colas, activas] = await Promise.all([
      this.colas.conteos(),
      this.ejecuciones.activasConServicio(),
    ]);
    return {
      generadoEn: new Date().toISOString(),
      colas,
      ejecuciones: activas.map(({ servicio, ...job }) => ({
        id: job.id,
        servicioId: job.servicioId,
        servicioNombre: servicio?.nombre ?? null,
        proveedor: servicio?.proveedor ?? null,
        estado: job.estado,
        periodo: job.periodo,
        intento: job.intento,
        filasProcesadas: job.filasProcesadas,
        filasTotales: job.filasTotales,
        progresoPercent: progresoEjecucion(job),
        iniciadoEn: job.iniciadoEn ? timestampToDate(job.iniciadoEn) : null,
      })),
    };
  }

  /**
   * Una única lectura periódica compartida por todos los clientes: se consulta mientras
   * haya al menos uno suscrito y se detiene al irse el último. Una lectura que sigue en
   * curso no se solapa con la siguiente.
   */
  flujo(intervaloMs = INTERVALO_MONITOREO_MS): Observable<EventoMonitoreo> {
    this.flujoCompartido ??= timer(0, intervaloMs).pipe(
      exhaustMap(() =>
        from(this.instantanea()).pipe(
          map((data): EventoMonitoreo => ({ type: 'instantanea', data })),
          catchError((error: unknown) => {
            this.logger.warn(`Lectura de monitoreo fallida: ${String(error)}`);
            return of<EventoMonitoreo>({
              type: 'error',
              data: { mensaje: 'No se pudo leer el estado de las colas.' },
            });
          }),
        ),
      ),
      share(),
    );
    return this.flujoCompartido;
  }
}
