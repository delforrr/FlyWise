import type { HorariosOperacion } from '../../../operaciones/dominio/operacion.js';
import type {
  Codigos,
  ConsultaOag,
  OperacionOag,
} from '../aplicacion/alcance-oag.js';

type Hora = { local?: string; utc?: string };
type Extremo = { airport?: Codigos; date?: Hora; time?: Hora };
type EstadoOag = {
  state?: string;
  updatedAt?: string;
  diversionAirport?: string;
  irregularOperationType?: string;
  departure?: { actualTime?: { outGate?: Hora } };
  arrival?: { actualTime?: { inGate?: Hora } };
};
type VueloOag = {
  scheduleInstanceKey?: string;
  originalFlight?: string;
  flightNumber?: string | number;
  serviceSuffix?: string;
  carrier?: Codigos;
  departure?: Extremo;
  arrival?: Extremo;
  codeshare?: { operatingFlight?: { code?: string } };
  statusDetails?: EstadoOag[];
};

const MAX_CLAVE_INSTANCIA = 200;
const MAX_DESFASE_MINUTOS = 14 * 60;

function instanteUtc(valor: unknown): number {
  if (typeof valor !== 'string') return NaN;
  const partes =
    /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?)(?:Z|\+00:00)?$/.exec(
      valor,
    );
  if (!partes) return NaN;
  const instante = Date.parse(`${partes[1]}T${partes[2]}Z`);
  return Number.isFinite(instante) &&
    new Date(instante).toISOString().slice(0, 10) === partes[1]
    ? instante
    : NaN;
}

function instanteProgramado(
  extremo: Extremo | undefined,
  referencia: keyof Hora,
) {
  const hora = extremo?.time?.[referencia];
  const hhmm =
    typeof hora === 'string' ? hora.replace(/^(\d{2})(\d{2})$/, '$1:$2') : '';
  return instanteUtc(`${extremo?.date?.[referencia]}T${hhmm}`);
}

function iso(instante: number) {
  return Number.isFinite(instante) ? new Date(instante).toISOString() : null;
}

function primerInstante(
  estados: EstadoOag[],
  hora: (estado: EstadoOag) => string | undefined,
) {
  for (const estado of estados) {
    const instante = instanteUtc(hora(estado));
    if (Number.isFinite(instante)) return instante;
  }
  return NaN;
}

function fechaEstado(estado: EstadoOag) {
  const fecha = instanteUtc(estado.updatedAt);
  return Number.isFinite(fecha) ? fecha : 0;
}

function salidaProgramada(vuelo: VueloOag) {
  const utc = instanteProgramado(vuelo.departure, 'utc');
  const local = instanteProgramado(vuelo.departure, 'local');
  const minutos = (local - utc) / 60_000;
  const desfase =
    Number.isInteger(minutos) && Math.abs(minutos) <= MAX_DESFASE_MINUTOS
      ? minutos
      : null;
  return {
    utc,
    desfase,
    fecha:
      desfase === null
        ? vuelo.departure?.date?.local
        : new Date(utc + desfase * 60_000).toISOString().slice(0, 10),
  };
}

type Programacion = ReturnType<typeof salidaProgramada>;

function claveInstanciaValida(clave: unknown) {
  return (
    typeof clave === 'string' &&
    Boolean(clave.trim()) &&
    clave.length <= MAX_CLAVE_INSTANCIA
  );
}

function esDelTramo(vuelo: VueloOag, consulta: ConsultaOag) {
  const campo = consulta.tipoCodigo === 'IATA' ? 'iata' : 'icao';
  return (
    vuelo.departure?.airport?.[campo] === consulta.origenCodigo &&
    vuelo.arrival?.airport?.[campo] === consulta.destinoCodigo
  );
}

function fechaDelMes(fecha: unknown, periodo: string): fecha is string {
  return (
    typeof fecha === 'string' &&
    fecha.slice(0, 7) === periodo &&
    Number.isFinite(instanteUtc(fecha + 'T00:00Z'))
  );
}

/** Identidad mínima de la operación; null si no es del tramo y mes pedidos o le falta algo. */
function identidadDe(
  vuelo: VueloOag,
  consulta: ConsultaOag,
  programacion: Programacion,
) {
  const numeroVuelo =
    String(vuelo.flightNumber ?? '') + (vuelo.serviceSuffix ?? '');
  const { fecha } = programacion;
  if (
    !esDelTramo(vuelo, consulta) ||
    !fechaDelMes(fecha, consulta.periodo) ||
    !/^\d{1,4}[A-Z]?$/.test(numeroVuelo) ||
    !vuelo.carrier ||
    !claveInstanciaValida(vuelo.scheduleInstanceKey)
  )
    return null;
  return {
    id: vuelo.scheduleInstanceKey as string,
    carrier: vuelo.carrier,
    fechaVuelo: fecha,
    numeroVuelo,
  };
}

/** Estados sin recuperaciones, del más reciente al más antiguo; null si solo había recuperaciones. */
function estadosVigentes(vuelo: VueloOag) {
  const detalles = detallesDe(vuelo);
  const estados = detalles.filter(
    (detalle) => detalle.irregularOperationType !== 'Recovery',
  );
  if (detalles.length && !estados.length) return null;
  return estados.sort((a, b) => fechaEstado(b) - fechaEstado(a));
}

function detallesDe(vuelo: VueloOag) {
  if (!Array.isArray(vuelo.statusDetails)) return [];
  return vuelo.statusDetails.filter(
    (detalle): detalle is EstadoOag =>
      Boolean(detalle) && typeof detalle === 'object',
  );
}

function esDesvio(detalle: EstadoOag) {
  return (
    detalle.state === 'Diverted' ||
    detalle.irregularOperationType === 'Diversion' ||
    detalle.irregularOperationType === 'Diverted' ||
    Boolean(detalle.diversionAirport)
  );
}

function horariosDe(
  vuelo: VueloOag,
  programacion: Programacion,
  estados: EstadoOag[],
  llegadaReal: number,
): HorariosOperacion {
  const salidaReal = primerInstante(
    estados,
    (detalle) => detalle.departure?.actualTime?.outGate?.utc,
  );
  return {
    salidaProgramadaUtc: iso(programacion.utc),
    salidaRealUtc: iso(salidaReal),
    llegadaProgramadaUtc: iso(instanteProgramado(vuelo.arrival, 'utc')),
    llegadaRealUtc: iso(llegadaReal),
    desfaseOrigenMinutos: programacion.desfase,
    evidenciaFecha:
      programacion.desfase === null ? 'fecha-informada' : 'desfase-origen',
  };
}

/** Resultado final de la operación según el último estado vigente. */
function resultadoDe(
  estado: EstadoOag | undefined,
  desviada: boolean,
  llegada: { programada: number; real: number },
) {
  if (estado?.state === 'Canceled')
    return { estado: 'CANCELLED' as const, demoraLlegadaMinutos: null };
  if (desviada && estado?.state === 'InGate')
    return { estado: 'DIVERTED' as const, demoraLlegadaMinutos: null };
  if (estado?.state !== 'InGate')
    return { estado: null, demoraLlegadaMinutos: null };
  if (!Number.isFinite(llegada.programada) || !Number.isFinite(llegada.real))
    return { estado: 'ARRIVED' as const, demoraLlegadaMinutos: null };
  // El redondeo hacia arriba conserva el umbral vigente de hasta 15 minutos exactos.
  return {
    estado: 'ARRIVED' as const,
    demoraLlegadaMinutos: Math.ceil(
      (llegada.real - llegada.programada) / 60_000,
    ),
  };
}

export function normalizarVueloOag(
  fila: unknown,
  consulta: ConsultaOag,
): OperacionOag | 'fuera-de-poblacion' | null {
  if (!fila || typeof fila !== 'object') return null;
  const vuelo = fila as VueloOag;
  if (vuelo.codeshare?.operatingFlight?.code || vuelo.originalFlight)
    return 'fuera-de-poblacion';
  const programacion = salidaProgramada(vuelo);
  const identidad = identidadDe(vuelo, consulta, programacion);
  if (!identidad) return null;
  const estados = estadosVigentes(vuelo);
  if (!estados) return 'fuera-de-poblacion';
  const estado = estados[0];
  const llegada = {
    programada: instanteProgramado(vuelo.arrival, 'utc'),
    real: primerInstante(
      estados,
      (detalle) => detalle.arrival?.actualTime?.inGate?.utc,
    ),
  };
  return {
    ...identidad,
    revision: estado ? fechaEstado(estado) : 0,
    horarios: horariosDe(vuelo, programacion, estados, llegada.real),
    ...resultadoDe(estado, estados.some(esDesvio), llegada),
  };
}
