/**
 * Carga mensual de OAG: qué rutas muestrear, en lotes que se publican de a uno durante
 * tandas de media hora, hasta cubrir el objetivo o llegar a la reserva de llamadas.
 */
import {
  claveDirigida,
  cubiertoPorFuenteCompleta,
  rankingPorRegiones,
  sentidosDe,
  type ParPopular,
  type TramoDirigido,
} from '../../../catalogo/dominio/popularidad-rutas.js';
import type { CoberturaTramo } from '../../../operaciones/dominio/cobertura.js';
import { fechasDeMuestra, PAGINAS_MUESTRA_OAG } from './muestra-oag.js';
import type { ConsumoOag } from './presupuesto-oag.js';

/** Rutas dirigidas con datos que se buscan cada mes. */
export const OBJETIVO_RUTAS_OAG = 300;
/** Cada lote es una ejecución: lo que como mucho se pierde ante un corte. */
export const TRAMOS_POR_LOTE_OAG = 10;
export const DURACION_TANDA_MS = 30 * 60 * 1000;
/** Llamadas que la carga mensual deja para pedidos manuales. */
export const RESERVA_LLAMADAS_OAG = 100;
/**
 * Días antes de la renovación en que la carga mensual puede gastar también la reserva:
 * las llamadas no se acumulan, y las que no se usan se pierden.
 */
const DIAS_RESERVA_LIBERADA = 3;

/** Seis tandas el día 7, de la 1 a las 6: las últimas son de repuesto. */
export const PROGRAMACION_OAG = {
  expresionCron: '0 1-6 7 * *',
  zonaHoraria: 'America/Argentina/Buenos_Aires',
} as const;

/**
 * Rutas del mes en orden de carga: primero las fijas del servicio y luego las más
 * populares en proporción por región, de ida y vuelta, sin lo que ya publican
 * completo el BTS y ANAC Brasil.
 */
export function planMensualOag(
  pares: readonly ParPopular[],
  fijas: readonly TramoDirigido[],
): TramoDirigido[] {
  const consultables = pares.filter(
    (par) => par.a.iata && par.b.iata && !cubiertoPorFuenteCompleta(par),
  );
  const ordenadas = [
    ...fijas,
    ...rankingPorRegiones(consultables).flatMap(sentidosDe),
  ];
  return [...new Map(ordenadas.map((t) => [claveDirigida(t), t])).values()];
}

export interface EstadoCampaniaOag {
  /** Rutas con datos este mes. */
  cargadas: number;
  sinDatos: number;
  /** Lo que falta, en orden, con las fechas que le tocan a cada ruta. */
  pendientes: (TramoDirigido & { fechas: string[] })[];
}

interface HistorialCampania {
  /** Coberturas publicadas del mes que se carga. */
  delMes: readonly CoberturaTramo[];
  /** Rutas sin datos en los últimos meses: no se vuelven a probar. */
  sinDatos: ReadonlySet<string>;
}

export function estadoCampania(
  plan: readonly TramoDirigido[],
  periodo: string,
  { delMes, sinDatos }: HistorialCampania,
): EstadoCampaniaOag {
  const leidas = new Set(
    delMes
      .filter(({ estado }) => estado === 'completo' || estado === 'parcial')
      .map(claveDirigida),
  );
  const pendientes = plan.flatMap((tramo, indice) => {
    const clave = claveDirigida(tramo);
    return leidas.has(clave) || sinDatos.has(clave)
      ? []
      : [{ ...tramo, fechas: fechasDeMuestra(periodo, indice) }];
  });
  return {
    cargadas: leidas.size,
    sinDatos: plan.filter((t) => sinDatos.has(claveDirigida(t))).length,
    pendientes,
  };
}

/**
 * El próximo lote: acotado por el objetivo y por las llamadas fuera de la reserva. Con la
 * cuota por vencer no rige ninguno de los dos y se carga hasta donde alcancen las llamadas.
 */
export function proximoLote(
  { cargadas, pendientes }: EstadoCampaniaOag,
  { restantes, renuevaEn }: Pick<ConsumoOag, 'restantes' | 'renuevaEn'>,
  ahora = Date.now(),
) {
  const paraObjetivo = OBJETIVO_RUTAS_OAG - cargadas;
  const conLlamadas = (llamadas: number) =>
    Math.floor(llamadas / PAGINAS_MUESTRA_OAG);
  let cuantos = paraObjetivo;
  if (restantes !== null)
    cuantos = cuotaPorVencer(renuevaEn, ahora)
      ? conLlamadas(restantes)
      : Math.min(paraObjetivo, conLlamadas(restantes - RESERVA_LLAMADAS_OAG));
  return pendientes.slice(
    0,
    Math.max(0, Math.min(TRAMOS_POR_LOTE_OAG, cuantos)),
  );
}

const cuotaPorVencer = (renuevaEn: string, ahora: number) =>
  Date.parse(renuevaEn) - ahora <= DIAS_RESERVA_LIBERADA * 24 * 60 * 60 * 1000;

/**
 * La tanda sigue si el lote terminó sin cortes (cuota, fallo o detención) y todavía no
 * pasó su media hora.
 */
export function tandaContinua(
  lote: { estado: string; resultado: unknown; hasta: number },
  ahora = Date.now(),
) {
  const tramos =
    (lote.resultado as { tramos?: { estado: string }[] } | null)?.tramos ?? [];
  return (
    lote.estado === 'completed' &&
    lote.hasta > ahora &&
    !tramos.some(({ estado }) =>
      ['parcial', 'sin-cuota', 'interrumpido'].includes(estado),
    )
  );
}
