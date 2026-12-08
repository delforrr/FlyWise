import type {
  AdaptadorOperaciones,
  FilaOperacion,
} from '../../../ingesta/aplicacion/adaptador-operaciones.js';
import {
  normalizarVueloOag,
  paginasOag,
  OAG_LIMITE_PREVIO,
  type CuotaOag,
} from './flight-info.js';
import {
  FalloOag,
  type CursorOag,
  type LecturaOag,
  type OperacionOag,
} from '../aplicacion/alcance-oag.js';

export const ADAPTADOR_OAG = Symbol('ADAPTADOR_OAG');

export class AdaptadorOag implements AdaptadorOperaciones<
  LecturaOag,
  OperacionOag,
  CursorOag
> {
  constructor(
    private readonly obtenerClave: () => string | undefined,
    private readonly limitePagina = OAG_LIMITE_PREVIO,
    private readonly obtenerCuota?: (clave: string) => CuotaOag,
  ) {}

  async *leerLotes({
    consulta,
    cursores,
    filasPrevias,
    totalEsperado,
    paginasEsperadas,
    limitePagina,
  }: LecturaOag) {
    const clave = this.obtenerClave()?.trim();
    if (!clave)
      throw new FalloOag('OAG no cuenta con una credencial configurada', {
        causa: 'FUENTE_NO_DISPONIBLE',
      });
    const limite =
      limitePagina ?? (cursores.length ? OAG_LIMITE_PREVIO : this.limitePagina);
    for await (const pagina of paginasOag(consulta, clave, {
      cursores,
      filas: filasPrevias,
      totalEsperado,
      limitePagina: limite,
      paginasEsperadas,
      cuota: this.obtenerCuota?.(clave),
    })) {
      const { filas, cursor, totalEsperado: total } = pagina;
      yield {
        cursor: cursor
          ? {
              valor: cursor,
              totalEsperado: total,
              paginasEsperadas: pagina.paginasEsperadas,
              limitePagina: limite,
            }
          : null,
        filas: filas.map((original): FilaOperacion<OperacionOag> => {
          const operacion = normalizarVueloOag(original, consulta);
          if (operacion === 'fuera-de-poblacion') return { tipo: operacion };
          if (!operacion)
            return {
              tipo: 'descarte',
              causa: 'formato',
              motivo: 'Fila OAG inválida',
              original,
            };
          return { tipo: 'operacion', operacion };
        }),
      };
    }
  }
}
