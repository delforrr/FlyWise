import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  claveTramoOag,
  type AlcanceOag,
  type AvanceOag,
} from './aplicacion/alcance-oag.js';
import { RedisService } from '../../infraestructura/redis/redis.service.js';
import { ColaOag } from './cola-oag.service.js';
import { SolicitudesOagRepository } from './infraestructura/solicitudes-oag.repository.js';

/** Descarta lo que otra carga superó y marca lo restante como heredado. */
function avanceVigente(
  { preparados, progreso, pagina, tramoPagina }: AvanceOag,
  superados: ReadonlySet<string>,
): AvanceOag {
  const vigente = (clave: string) => !superados.has(clave);
  const retomada = tramoPagina && vigente(tramoPagina) ? pagina : undefined;
  return {
    preparados: preparados.filter((t) => vigente(claveTramoOag(t.alcance))),
    progreso: {
      ...progreso,
      heredado: {
        filas: progreso.total + (retomada?.total ?? 0),
        paginas: progreso.paginas + (retomada?.cursores.length ?? 0),
      },
    },
    pagina: retomada,
    tramoPagina: retomada && tramoPagina,
  };
}

const VIGENCIA_DETENCION_S = 30 * 24 * 60 * 60;
/** Aparte de `job.data`, que el worker reescribe con cada página. */
const llaveDetencion = (id: string) => `flywise:oag:detener:${id}`;

/**
 * Detener una carga publicando lo leído, y el avance que un reintento hereda del trabajo
 * anterior para no volver a gastar cuota.
 */
@Injectable()
export class ReanudacionOagService {
  constructor(
    private readonly cola: ColaOag,
    private readonly solicitudes: SolicitudesOagRepository,
    private readonly redis: RedisService,
  ) {}

  /** Pide detener una carga activa; si espera un reintento, la adelanta para publicar ya. */
  async detener(id: string) {
    const ejecucion = await this.solicitudes.buscarEjecucion(id);
    if (!ejecucion) throw new NotFoundException('Ejecución OAG inexistente');
    if (!['pending', 'running'].includes(ejecucion.estado))
      throw new ConflictException('La carga ya terminó');
    await this.redis
      .getClient()
      .set(llaveDetencion(id), '1', 'EX', VIGENCIA_DETENCION_S);
    const trabajo = await this.cola.queue.getJob(id);
    if (trabajo && (await trabajo.isDelayed())) {
      await trabajo.updateData({ ...trabajo.data, reintentarDesde: undefined });
      await trabajo.promote();
    }
    return { ejecucionId: id };
  }

  async detencionPedida(id: string) {
    return (await this.redis.getClient().get(llaveDetencion(id))) !== null;
  }

  /** Undefined si no hay nada que heredar o el trabajo anterior ya no está en la cola. */
  async avanceHeredado(alcance: AlcanceOag): Promise<AvanceOag | undefined> {
    const { reanudaDe } = alcance;
    if (!reanudaDe) return undefined;
    const avance = (await this.cola.queue.getJob(reanudaDe))?.data.avance;
    if (!avance) return undefined;
    const tramos = [alcance, ...(alcance.otrosTramos ?? [])];
    const superados = await this.solicitudes.tramosSuperados(reanudaDe, tramos);
    return avanceVigente(avance, superados);
  }
}
