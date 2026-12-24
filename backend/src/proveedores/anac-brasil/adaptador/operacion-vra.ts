import type { HorariosOperacion } from '../../../operaciones/dominio/operacion.js';

/**
 * Una fila del VRA (Voo Regular Ativo) de ANAC Brasil normalizada. Los horarios del VRA
 * están en hora de Brasília, que desde 2019 no tiene horario de verano: UTC−3 fijo. Por eso
 * solo se admiten meses desde 2020 (ver `PRIMER_PERIODO_VRA`).
 */
export type OperacionVra = {
  identidad: string;
  numeroFila: number;
  empresaIcao: string;
  origenIcao: string;
  destinoIcao: string;
  fechaVuelo: string;
  numeroVuelo: string;
  estado: 'ARRIVED' | 'CANCELLED';
  demoraLlegadaMinutos: number | null;
  horarios: HorariosOperacion;
};

export type CausaDescarteVra = 'identidad' | 'formato' | 'elegibilidad';
type DescarteVra = { causa: CausaDescarteVra; motivo: string };
export type FilaVra = Record<string, string>;

export const PRIMER_PERIODO_VRA = '2020-01';
const DESFASE_BRASILIA_MINUTOS = -180;

/** Columnas del CSV del VRA, tal como las publica ANAC. */
export const COLUMNAS_VRA = {
  empresa: 'ICAO Empresa Aérea',
  numero: 'Número Voo',
  tipoLinea: 'Código Tipo Linha',
  origen: 'ICAO Aeródromo Origem',
  destino: 'ICAO Aeródromo Destino',
  partidaPrevista: 'Partida Prevista',
  partidaReal: 'Partida Real',
  llegadaPrevista: 'Chegada Prevista',
  llegadaReal: 'Chegada Real',
  situacion: 'Situação Voo',
} as const;

// N: doméstica regular de pasajeros; I: internacional regular. Las de carga (C, G) y las
// demás quedan fuera de la puntualidad de pasajeros.
const TIPOS_LINEA = new Set(['N', 'I']);
const SITUACIONES = { REALIZADO: 'ARRIVED', CANCELADO: 'CANCELLED' } as const;
const EMPRESA = /^[A-Z0-9]{3}$/;
const AERODROMO = /^[A-Z0-9]{4}$/;
/** Prefijos ICAO de los aeródromos de Brasil. */
const AERODROMO_BRASIL = /^S[BDIJNSW]/;
// Hay números con prefijo de letra (p. ej. «Z9350», vuelos extra): se aceptan tal cual.
const NUMERO = /^[A-Z0-9]{1,6}$/;
const FECHA_HORA =
  /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})(?:\.\d+)?$/;

type Instante = { local: string; utcMs: number };

/** Fecha y hora de Brasília → instante; null si el VRA la informa vacía o `null`. */
export function instanteVra(
  texto: string | undefined,
): Instante | null | 'invalido' {
  const valor = texto?.trim() ?? '';
  if (!valor || valor === 'null') return null;
  const partes = FECHA_HORA.exec(valor);
  if (!partes) return 'invalido';
  const [, anio, mes, dia, hora, minuto] = partes.map(Number);
  const utcMs =
    Date.UTC(anio, mes - 1, dia, hora, minuto) -
    DESFASE_BRASILIA_MINUTOS * 60_000;
  const local = valor.slice(0, 10);
  // Date.UTC normaliza fechas imposibles (31 de abril): se detectan comparando.
  const normalizada = new Date(Date.UTC(anio, mes - 1, dia)).toISOString();
  if (normalizada.slice(0, 10) !== local || hora > 23 || minuto > 59)
    return 'invalido';
  return { local, utcMs };
}

const iso = (instante: Instante | null) =>
  instante ? new Date(instante.utcMs).toISOString() : null;

function descarteDeTipo(row: FilaVra): DescarteVra | null {
  const c = COLUMNAS_VRA;
  if (!TIPOS_LINEA.has(row[c.tipoLinea] ?? ''))
    return { causa: 'elegibilidad', motivo: 'Línea de carga o no regular' };
  if (!((row[c.situacion] ?? '') in SITUACIONES))
    return { causa: 'elegibilidad', motivo: 'Situación del vuelo desconocida' };
  return null;
}

function descarteDeExtremos(
  origen: string,
  destino: string,
): DescarteVra | null {
  if (!AERODROMO.test(origen) || !AERODROMO.test(destino))
    return { causa: 'identidad', motivo: 'Código ICAO de aeródromo inválido' };
  if (origen === destino)
    return { causa: 'elegibilidad', motivo: 'Extremos idénticos' };
  // Son otros tramos de vuelos que pasan por Brasil: ANAC casi solo informa sus
  // cancelaciones, y publicarlos mostraba rutas como EZE → MAD con el 100 % cancelado.
  if (!AERODROMO_BRASIL.test(origen) && !AERODROMO_BRASIL.test(destino))
    return { causa: 'elegibilidad', motivo: 'Vuelo que no toca Brasil' };
  return null;
}

function descarteDeCampos(row: FilaVra): DescarteVra | null {
  const c = COLUMNAS_VRA;
  if (!EMPRESA.test(row[c.empresa] ?? ''))
    return { causa: 'identidad', motivo: 'Código ICAO de empresa inválido' };
  const extremos = descarteDeExtremos(
    row[c.origen] ?? '',
    row[c.destino] ?? '',
  );
  if (extremos) return extremos;
  if (!NUMERO.test(row[c.numero] ?? ''))
    return { causa: 'formato', motivo: 'Número de vuelo inválido' };
  return null;
}

type Horarios = Record<
  'partidaPrevista' | 'partidaReal' | 'llegadaPrevista' | 'llegadaReal',
  Instante | null
>;

function horariosDe(row: FilaVra): Horarios | DescarteVra {
  const c = COLUMNAS_VRA;
  const leidos = {
    partidaPrevista: instanteVra(row[c.partidaPrevista]),
    partidaReal: instanteVra(row[c.partidaReal]),
    llegadaPrevista: instanteVra(row[c.llegadaPrevista]),
    llegadaReal: instanteVra(row[c.llegadaReal]),
  };
  if (Object.values(leidos).includes('invalido'))
    return { causa: 'formato', motivo: 'Fecha y hora inválidas' };
  return leidos as Horarios;
}

/** Demora de llegada en minutos: solo para vuelos realizados con ambas llegadas. */
function demoraDe(estado: OperacionVra['estado'], h: Horarios) {
  if (estado !== 'ARRIVED' || !h.llegadaPrevista || !h.llegadaReal) return null;
  return Math.round((h.llegadaReal.utcMs - h.llegadaPrevista.utcMs) / 60_000);
}

export function normalizarVra(
  row: FilaVra,
  periodo: string,
  numeroFila: number,
): OperacionVra | DescarteVra {
  const descarte = descarteDeTipo(row) ?? descarteDeCampos(row);
  if (descarte) return descarte;
  const h = horariosDe(row);
  if ('causa' in h) return h;
  // Sin partida prevista es un vuelo no programado: no tiene puntualidad que medir.
  if (!h.partidaPrevista)
    return { causa: 'elegibilidad', motivo: 'Vuelo sin horario previsto' };
  const fechaVuelo = h.partidaPrevista.local;
  if (!fechaVuelo.startsWith(`${periodo}-`))
    return {
      causa: 'elegibilidad',
      motivo: 'Fecha fuera del mes seleccionado',
    };
  const c = COLUMNAS_VRA;
  const estado = SITUACIONES[row[c.situacion] as keyof typeof SITUACIONES];
  const numero = row[c.numero];
  const numeroVuelo = /^\d+$/.test(numero) ? String(Number(numero)) : numero;
  return {
    identidad: [
      fechaVuelo,
      row[c.empresa],
      numeroVuelo,
      row[c.origen],
      row[c.destino],
      row[c.partidaPrevista].slice(11, 16),
    ].join(':'),
    numeroFila,
    empresaIcao: row[c.empresa],
    origenIcao: row[c.origen],
    destinoIcao: row[c.destino],
    fechaVuelo,
    numeroVuelo,
    estado,
    demoraLlegadaMinutos: demoraDe(estado, h),
    horarios: {
      salidaProgramadaUtc: iso(h.partidaPrevista),
      salidaRealUtc: iso(h.partidaReal),
      llegadaProgramadaUtc: iso(h.llegadaPrevista),
      llegadaRealUtc: iso(h.llegadaReal),
      // La hora es de Brasília aun en aeródromos extranjeros: no es el desfase del origen.
      desfaseOrigenMinutos: null,
      evidenciaFecha: 'fecha-informada',
    },
  };
}
