import type { AdaptadorOperaciones } from '../../../ingesta/aplicacion/adaptador-operaciones.js';
import { ingerirOperaciones } from '../../../ingesta/aplicacion/ingesta-operaciones.js';
import type { EstadoCobertura } from '../../../operaciones/dominio/cobertura.js';
import {
  claveTramoOag,
  type AlcanceOag,
  type AvanceOag,
  type CheckpointOag,
  type CursorOag,
  type InformeTramoOag,
  type LecturaOag,
  type OperacionOag,
  type ProgresoOag,
  type TramoLeido,
  type TramoOag,
} from './alcance-oag.js';
import type { RepositorioCargaOag } from './repositorio-carga-oag.js';
import { AcumuladorTramoOag } from './acumulador-tramo-oag.js';
import { prepararPublicacionOag } from './preparar-publicacion-oag.js';
import { PresupuestoOagAgotado } from './presupuesto-oag.js';
import {
  hayQuePublicar,
  informeSinLeer,
  progresoTramosOag,
  type ProgresoTramosOag,
} from './progreso-tramos-oag.js';

/**
 * Qué hacer ante un fallo leyendo un tramo: `saltar` solo ese tramo, `cortar` la carga
 * publicando lo completo, o `propagar` para que la cola reintente o la ejecución falle.
 */
export type AccionAnteFalloOag = 'saltar' | 'cortar' | 'propagar';

interface ContinuacionCargaOag {
  anterior?: AvanceOag;
  guardar(avance: AvanceOag): Promise<void>;
  /** Avance para seguir la carga; no se usa para reanudarla. */
  informar?(progreso: ProgresoTramosOag): Promise<void>;
  alFallar?(error: unknown): AccionAnteFalloOag;
  /** El administrador pidió detener: no se llama más a OAG y se publica lo leído. */
  detenida?(): Promise<boolean>;
  /** Terminó el tiempo de la tanda: los tramos que faltan quedan para la siguiente. */
  vencida?(): boolean;
}

class CargaDetenidaOag extends Error {}
/** La muestra de un tramo no trae nada medible: no vale la pena seguir leyéndolo. */
class TramoSinDatosOag extends Error {}

/** Con tantos tramos seguidos fallando, el problema no es del tramo. */
const MAXIMO_FALLOS_SEGUIDOS = 3;

/** Qué hacer al terminar cada página de un tramo. */
interface AvisosTramo {
  guardar(checkpoint: CheckpointOag): Promise<void>;
  informar(actual: InformeTramoOag): Promise<void>;
}

/** Estado compartido de la carga mientras recorre los tramos. */
interface CargaEnCurso {
  tramos: TramoOag[];
  /** Resultado de cada tramo ya recorrido, en orden. */
  resultados: TramoLeido[];
  completos: Map<string, TramoLeido>;
  progreso: ProgresoOag;
  continuacion: ContinuacionCargaOag;
  /** Presente cuando ya no se lee más: cómo quedan los tramos restantes. */
  corte?: 'sin-cuota' | 'interrumpido' | 'pendiente';
  fallosSeguidos: number;
  error?: Error;
}

async function informarAvance(
  { tramos, resultados, progreso, continuacion }: CargaEnCurso,
  actual?: InformeTramoOag,
) {
  await continuacion.informar?.(
    progresoTramosOag(tramos, resultados, progreso, actual),
  );
}

const avanceDe = (
  { completos }: CargaEnCurso,
  progreso: ProgresoOag,
): AvanceOag => ({ preparados: [...completos.values()], progreso });

const sinObservaciones = (informe: InformeTramoOag, alcance: TramoOag) => ({
  alcance,
  observaciones: [],
  informe,
});

function iniciarCarga(
  alcance: AlcanceOag,
  progreso: ProgresoOag,
  continuacion: ContinuacionCargaOag,
): CargaEnCurso {
  const { anterior } = continuacion;
  return {
    tramos: [alcance, ...(alcance.otrosTramos ?? [])],
    resultados: [],
    completos: new Map(
      anterior?.preparados.map((t) => [claveTramoOag(t.alcance), t]),
    ),
    progreso: Object.assign(progreso, anterior?.progreso),
    continuacion,
    fallosSeguidos: 0,
  };
}

const sinDatos = (alcance: TramoOag, acumulado: AcumuladorTramoOag) =>
  Boolean(alcance.fechas) && acumulado.sinEvidencia;

/** De un tramo sin datos no se guarda ningún vuelo. */
const tramoLeido = (
  alcance: TramoOag,
  acumulado: AcumuladorTramoOag,
  estado: EstadoCobertura,
): TramoLeido => ({
  alcance,
  observaciones:
    estado === 'sin-datos'
      ? []
      : prepararPublicacionOag(acumulado.candidatos.values(), alcance),
  informe: acumulado.informe(alcance, estado),
});

/** Al menos un tramo por lote: sin nada leído no habría qué publicar. */
function marcarVencimiento(carga: CargaEnCurso) {
  if (carga.resultados.length && carga.continuacion.vencida?.())
    carga.corte ??= 'pendiente';
}

/** Cómo queda un tramo cuya lectura se cortó a propósito; otro error se relanza. */
function estadoAlCortar(
  carga: CargaEnCurso,
  acumulado: AcumuladorTramoOag,
  error: unknown,
): EstadoCobertura {
  if (error instanceof TramoSinDatosOag) return 'sin-datos';
  if (error instanceof CargaDetenidaOag) {
    carga.corte = 'interrumpido';
    return 'parcial';
  }
  if (!(error instanceof PresupuestoOagAgotado)) throw error;
  return acumulado.leyoAlgo ? 'parcial' : 'sin-cuota';
}

/** Página guardada de este tramo; sin identificar, es la del primero que falta. */
function paginaDe(
  { tramos, continuacion, completos }: CargaEnCurso,
  tramo: TramoOag,
) {
  const { anterior } = continuacion;
  const clave =
    anterior?.tramoPagina ??
    tramos.map(claveTramoOag).find((c) => !completos.has(c));
  return clave === claveTramoOag(tramo) ? anterior?.pagina : undefined;
}

/**
 * Lee los tramos en orden y deja la ejecución lista para publicar. Si el presupuesto
 * mensual se agota o un fallo corta la carga, se publica lo leído; solo falla si no
 * quedó nada para publicar. El avance guardado permite reanudar sin releer.
 */
export class CargarOag {
  constructor(
    private readonly adaptador: AdaptadorOperaciones<
      LecturaOag,
      OperacionOag,
      CursorOag
    >,
    private readonly repositorio: RepositorioCargaOag,
  ) {}

  async ejecutar(
    { id, intento }: { id: string; intento: number },
    alcance: AlcanceOag,
    progreso: ProgresoOag,
    continuacion: ContinuacionCargaOag,
  ) {
    const carga = iniciarCarga(alcance, progreso, continuacion);
    await informarAvance(carga);
    for (const tramo of carga.tramos) {
      carga.resultados.push(await this.siguienteTramo(carga, tramo));
      await informarAvance(carga);
    }
    if (!hayQuePublicar(carga.resultados))
      throw carga.error ?? new PresupuestoOagAgotado();
    await this.repositorio.guardar(id, intento, carga.resultados, progreso);
  }

  /** Reutiliza lo ya completo; con la carga cortada, no llama a OAG. */
  private async siguienteTramo(carga: CargaEnCurso, tramo: TramoOag) {
    const previo = carga.completos.get(claveTramoOag(tramo));
    if (previo) return previo;
    marcarVencimiento(carga);
    if (!carga.corte && (await carga.continuacion.detenida?.())) {
      carga.corte = 'interrumpido';
      const leidas = paginaDe(carga, tramo);
      if (leidas) return this.cerrarSinLeer(carga, tramo, leidas);
    }
    if (carga.corte)
      return sinObservaciones(informeSinLeer(tramo, carga.corte), tramo);
    return this.leerTramo(carga, tramo);
  }

  /** Publica como parcial las páginas que un intento anterior ya había leído. */
  private cerrarSinLeer(
    { progreso }: CargaEnCurso,
    alcance: TramoOag,
    checkpoint: CheckpointOag,
  ): TramoLeido {
    const acumulado = new AcumuladorTramoOag(
      this.repositorio,
      progreso,
      checkpoint,
      () => Promise.resolve(),
    );
    return tramoLeido(alcance, acumulado, 'parcial');
  }

  private async leerTramo(
    carga: CargaEnCurso,
    alcance: TramoOag,
  ): Promise<TramoLeido> {
    const { progreso, continuacion } = carga;
    const previo = { ...progreso };
    const checkpoint = paginaDe(carga, alcance);
    const avisos: AvisosTramo = {
      guardar: (pagina) =>
        continuacion.guardar({
          ...avanceDe(carga, previo),
          pagina,
          tramoPagina: claveTramoOag(alcance),
        }),
      informar: (actual) => informarAvance(carga, actual),
    };
    const acumulado: AcumuladorTramoOag = new AcumuladorTramoOag(
      this.repositorio,
      progreso,
      checkpoint,
      async (pagina) => {
        await avisos.guardar(pagina);
        await avisos.informar(acumulado.informe(alcance, 'leyendo'));
        if (sinDatos(alcance, acumulado)) throw new TramoSinDatosOag();
        if (await continuacion.detenida?.()) throw new CargaDetenidaOag();
      },
    );
    let estado: EstadoCobertura;
    try {
      estado = await this.leerPaginas(carga, alcance, acumulado, checkpoint);
    } catch (error) {
      this.registrarFallo(carga, error);
      // Sus filas no se publican: no cuentan como recibidas ni como descartadas.
      progreso.total = previo.total;
      progreso.descartadas = previo.descartadas;
      return sinObservaciones(
        acumulado.informe(alcance, 'interrumpido'),
        alcance,
      );
    }
    const leido = tramoLeido(alcance, acumulado, estado);
    await this.cerrarTramo(carga, leido);
    return leido;
  }

  /** Solo un tramo terminado entra en el avance; cortado, se conserva su página. */
  private async cerrarTramo(carga: CargaEnCurso, leido: TramoLeido) {
    carga.fallosSeguidos = 0;
    if (!['completo', 'sin-datos'].includes(leido.informe.estado)) {
      carga.corte ??= 'sin-cuota';
      return;
    }
    carga.completos.set(claveTramoOag(leido.alcance), leido);
    await carga.continuacion.guardar(avanceDe(carga, carga.progreso));
  }

  private registrarFallo(carga: CargaEnCurso, error: unknown) {
    const accion = carga.continuacion.alFallar?.(error) ?? 'propagar';
    if (accion === 'propagar') throw error;
    carga.error =
      error instanceof Error ? error : new Error('Fallo OAG', { cause: error });
    carga.fallosSeguidos++;
    if (accion === 'cortar' || carga.fallosSeguidos >= MAXIMO_FALLOS_SEGUIDOS)
      carga.corte = 'interrumpido';
  }

  /** Lee hasta la última página o hasta que se agota el presupuesto mensual. */
  private async leerPaginas(
    carga: CargaEnCurso,
    alcance: TramoOag,
    acumulado: AcumuladorTramoOag,
    checkpoint: CheckpointOag | undefined,
  ): Promise<EstadoCobertura> {
    const { progreso } = carga;
    try {
      await ingerirOperaciones(
        this.adaptador,
        {
          consulta: alcance,
          cursores: acumulado.cursores,
          filasPrevias: checkpoint?.total ?? 0,
          totalEsperado: checkpoint?.totalEsperado,
          paginasEsperadas: checkpoint?.paginasEsperadas,
          limitePagina: checkpoint?.limitePagina,
          alRepetirPagina: () => {
            progreso.repeticiones = (progreso.repeticiones ?? 0) + 1;
          },
        },
        acumulado,
      );
      return sinDatos(alcance, acumulado) ? 'sin-datos' : 'completo';
    } catch (error) {
      return estadoAlCortar(carga, acumulado, error);
    }
  }
}
