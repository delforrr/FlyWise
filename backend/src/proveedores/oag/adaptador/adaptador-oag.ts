import type {
  AdaptadorOperaciones,
  FilaOperacion,
} from '../../../ingesta/aplicacion/adaptador-operaciones.js';
import {
  normalizarVueloOag,
  paginasMuestraOag,
  paginasOag,
  OAG_LIMITE_PREVIO,
  type ControlesDescargaOag,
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
    /** Ritmo y presupuesto de la suscripción: los comparten todas las lecturas con esa clave. */
    private readonly obtenerControles?: (clave: string) => ControlesDescargaOag,
  ) {}

  async *leerLotes({
    consulta,
    cursores,
    filasPrevias,
    totalEsperado,
    paginasEsperadas,
    limitePagina,
    alRepetirPagina,
  }: LecturaOag) {
    const clave = this.obtenerClave()?.trim();
    if (!clave)
      throw new FalloOag('OAG no cuenta con una credencial configurada', {
        causa: 'FUENTE_NO_DISPONIBLE',
      });
    const limite =
      limitePagina ?? (cursores.length ? OAG_LIMITE_PREVIO : this.limitePagina);
    const continuacion = {
      cursores,
      filas: filasPrevias,
      totalEsperado,
      limitePagina: limite,
      paginasEsperadas,
      ...this.obtenerControles?.(clave),
      alRepetir: alRepetirPagina,
    };
    const { fechas } = consulta;
    const paginas = fechas
      ? paginasMuestraOag({ ...consulta, fechas }, clave, continuacion)
      : paginasOag(consulta, clave, continuacion);
    for await (const pagina of paginas) {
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
