import { esFechaIso } from '../../../operaciones/dominio/fechas.js';
import type { HorariosOperacion } from '../../../operaciones/dominio/operacion.js';

export const fechaInformadaBts: HorariosOperacion = {
  salidaProgramadaUtc: null,
  salidaRealUtc: null,
  llegadaProgramadaUtc: null,
  llegadaRealUtc: null,
  desfaseOrigenMinutos: null,
  evidenciaFecha: 'fecha-informada',
};

export type CausaDescarteBts = 'identidad' | 'formato' | 'elegibilidad';
type DescarteBts = { causa: CausaDescarteBts; motivo: string };

export type FilaBts = Record<string, string>;
export type OperacionBts = {
  identidad: string;
  numeroFila: number;
  origenBts: string;
  destinoBts: string;
  operadorBts: string;
  codigoOrigen: string;
  codigoDestino: string;
  codigoOperador: string;
  fechaVuelo: string;
  numeroVuelo: string;
  estado: 'ARRIVED' | 'CANCELLED' | 'DIVERTED';
  demoraLlegadaMinutos: number | null;
};

const CAMPOS_IDENTIDAD = [
  'DOT_ID_Reporting_Airline',
  'Flight_Number_Reporting_Airline',
  'OriginAirportID',
  'DestAirportID',
];
const HORA_PROGRAMADA = /^(?:[01]\d|2[0-3])[0-5]\d$|^2400$/;
const BANDERA_BTS = /^[01](?:\.0+)?$/;
const DEMORA_ENTERA = /^[+-]?\d+(?:\.0+)?$/;
const ENTERO_32_MIN = -2147483648;
const ENTERO_32_MAX = 2147483647;

type EstadoBts = OperacionBts['estado'];

function descarteDeFecha(date: string | undefined, periodo: string) {
  if (!date || !esFechaIso(date))
    return { causa: 'formato', motivo: 'Fecha de vuelo inválida' } as const;
  if (!date.startsWith(`${periodo}-`))
    return {
      causa: 'elegibilidad',
      motivo: 'Fecha fuera del mes seleccionado',
    } as const;
  return null;
}

function descarteDeCampos(row: FilaBts) {
  const campo = CAMPOS_IDENTIDAD.find((key) => !/^\d+$/.test(row[key] ?? ''));
  if (campo)
    return {
      causa: 'identidad',
      motivo: `Identificador inválido: ${campo}`,
    } as const;
  if (row.OriginAirportID === row.DestAirportID)
    return { causa: 'elegibilidad', motivo: 'Extremos idénticos' } as const;
  if (!HORA_PROGRAMADA.test(row.CRSDepTime ?? ''))
    return { causa: 'formato', motivo: 'Hora programada inválida' } as const;
  if (
    !BANDERA_BTS.test(row.Cancelled ?? '') ||
    !BANDERA_BTS.test(row.Diverted ?? '')
  )
    return {
      causa: 'elegibilidad',
      motivo: 'Resultado final desconocido',
    } as const;
  return null;
}

function estadoDe(row: FilaBts): EstadoBts {
  if (Number(row.Cancelled) === 1) return 'CANCELLED';
  return Number(row.Diverted) === 1 ? 'DIVERTED' : 'ARRIVED';
}

/** La demora solo existe para vuelos que llegaron y debe ser un entero de 32 bits. */
function demoraDe(row: FilaBts, estado: EstadoBts) {
  const texto = row.ArrDelay?.trim();
  if (estado !== 'ARRIVED' || !texto) return { demora: null };
  const demora = Number(texto);
  const valida =
    DEMORA_ENTERA.test(texto) &&
    Number.isInteger(demora) &&
    demora >= ENTERO_32_MIN &&
    demora <= ENTERO_32_MAX;
  return valida ? { demora } : { error: 'Demora de llegada inválida' };
}

export function normalizarBts(
  row: FilaBts,
  periodo: string,
  numeroFila: number,
): OperacionBts | DescarteBts {
  const date = row.FlightDate?.slice(0, 10);
  const descarte = descarteDeFecha(date, periodo) ?? descarteDeCampos(row);
  if (descarte) return descarte;
  const estado = estadoDe(row);
  const { demora, error } = demoraDe(row, estado);
  if (error) return { causa: 'formato', motivo: error };
  return {
    identidad: [
      date,
      row.DOT_ID_Reporting_Airline,
      row.Flight_Number_Reporting_Airline,
      row.OriginAirportID,
      row.DestAirportID,
      row.CRSDepTime,
    ].join(':'),
    numeroFila,
    origenBts: row.OriginAirportID,
    destinoBts: row.DestAirportID,
    operadorBts: row.DOT_ID_Reporting_Airline,
    codigoOrigen: row.Origin ?? '',
    codigoDestino: row.Dest ?? '',
    codigoOperador:
      row.IATA_CODE_Reporting_Airline ?? row.Reporting_Airline ?? '',
    fechaVuelo: date,
    numeroVuelo: row.Flight_Number_Reporting_Airline,
    estado,
    demoraLlegadaMinutos: demora ?? null,
  };
}
