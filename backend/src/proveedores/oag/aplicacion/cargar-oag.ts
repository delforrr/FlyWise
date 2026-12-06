import type { AdaptadorOperaciones } from '../../../ingesta/aplicacion/adaptador-operaciones.js';
import { ingerirOperaciones } from '../../../ingesta/aplicacion/ingesta-operaciones.js';
import {
  type AlcanceOag,
  type AvanceOag,
  type CheckpointOag,
  type CursorOag,
  type LecturaOag,
  type OperacionOag,
  type ProgresoOag,
  type TramoLeido,
  type TramoOag,
} from './alcance-oag.js';
import type { RepositorioCargaOag } from './repositorio-carga-oag.js';
import { AcumuladorTramoOag } from './acumulador-tramo-oag.js';
import { prepararPublicacionOag } from './preparar-publicacion-oag.js';

interface ContinuacionCargaOag {
  anterior?: AvanceOag;
  guardar(avance: AvanceOag): Promise<void>;
}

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
    const tramos = [alcance, ...(alcance.otrosTramos ?? [])];
    const preparados = [...(continuacion.anterior?.preparados ?? [])];
    const pagina =
      continuacion.anterior?.pagina ??
      (tramos.length === 1 ? alcance.checkpoint : undefined);
    Object.assign(progreso, continuacion.anterior?.progreso);
    for (const [indice, tramo] of tramos.slice(preparados.length).entries()) {
      const progresoPrevio = { ...progreso };
      preparados.push(
        await this.leerTramo(
          tramo,
          progreso,
          indice === 0 ? pagina : undefined,
          (pagina) =>
            continuacion.guardar({
              preparados,
              progreso: progresoPrevio,
              pagina,
            }),
        ),
      );
      // Conserva los tramos ya leídos y permite reintentar la persistencia final.
      await continuacion.guardar({ preparados, progreso });
    }
    await this.repositorio.guardar(id, intento, preparados, progreso);
  }

  private async leerTramo(
    alcance: TramoOag,
    progreso: ProgresoOag,
    checkpoint: CheckpointOag | undefined,
    continuar: (checkpoint: CheckpointOag) => Promise<void>,
  ): Promise<TramoLeido> {
    const acumulado = new AcumuladorTramoOag(
      this.repositorio,
      progreso,
      checkpoint,
      continuar,
    );
    await ingerirOperaciones(
      this.adaptador,
      {
        consulta: alcance,
        cursores: acumulado.cursores,
        filasPrevias: checkpoint?.total ?? 0,
        totalEsperado: checkpoint?.totalEsperado,
        paginasEsperadas: checkpoint?.paginasEsperadas,
        limitePagina: checkpoint?.limitePagina,
      },
      acumulado,
    );
    return {
      alcance,
      observaciones: prepararPublicacionOag(
        acumulado.candidatos.values(),
        alcance,
      ),
    };
  }
}
