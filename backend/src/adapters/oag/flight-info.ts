import { setTimeout as esperar } from 'node:timers/promises';
import type { HorariosOperacion } from '../../entities/vuelos/domain/operacion.js';

import {
  FalloOag,
  type Codigos,
  type ConsultaOag,
  type OperacionOag,
} from '../../ingestion/application/oag/alcance-oag.js';

export class FalloTransitorioOag extends FalloOag {
  constructor(
    mensaje: string,
    readonly reintentarDesde?: number,
    causa?: unknown,
  ) {
    super(mensaje, { cause: causa });
  }
}
/** Tipo y código de la cadena de causas; omite mensajes, que pueden citar la URL. */
export function describirCausaOag(error: Error) {
  const partes: string[] = [];
  for (
    let causa = error.cause;
    causa instanceof Error && partes.length < 3;
    causa = causa.cause
  ) {
    const { code } = causa as { code?: unknown };
    partes.push(
      typeof code === 'string' ? `${causa.name} (${code})` : causa.name,
    );
  }
  return partes.join(' <- ');
}
export class CredencialOagRechazada extends FalloOag {}
export const OAG_ENDPOINT = 'https://api.oag.com/flight-instances';
export const OAG_CLAVE_ENTORNO = 'OAG_SUBSCRIPTION_KEY';
export const OAG_LIMITE_PREVIO = 10;
// Un 429 breve es el ritmo normal de la suscripción: se repite la misma página.
const MAX_REPETICIONES_429 = 3;
const MAX_ESPERA_429_MS = 120_000;

export type CuotaOag = {
  reservar(): Promise<void>;
  pausar(hasta: number): Promise<void>;
};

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

export async function* paginasOag(
  consulta: ConsultaOag,
  clave: string,
  cursoresPrevios: string[] = [],
  filasPrevias = 0,
  totalEsperado?: number,
  {
    limitePagina = OAG_LIMITE_PREVIO,
    paginasEsperadas,
    cuota,
  }: {
    limitePagina?: number;
    paginasEsperadas?: number;
    cuota?: CuotaOag;
  } = {},
) {
  const url = new URL(OAG_ENDPOINT);
  const [anio, mes] = consulta.periodo.split('-').map(Number);
  const ultimoDia = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  url.search = new URLSearchParams({
    version: 'v2',
    DepartureAirport: consulta.origenCodigo,
    ArrivalAirport: consulta.destinoCodigo,
    DepartureDateTime: `${consulta.periodo}-01/${consulta.periodo}-${ultimoDia}`,
    CodeType: consulta.tipoCodigo,
    Content: 'Status',
    Codeshare: 'Operating',
    ServiceType: 'Passenger',
    Limit: String(limitePagina),
  }).toString();
  const cursores = new Set(cursoresPrevios);
  if (cursoresPrevios.length)
    url.searchParams.set('After', cursoresPrevios[cursoresPrevios.length - 1]);
  let total = filasPrevias;
  for (;;) {
    const numeroPagina = cursores.size + 1;
    let pagina: {
      data?: unknown;
      paging?: {
        next?: string | null;
        totalCount?: number;
        totalPages?: number;
      };
    };
    const respuesta = await descargarPagina(url, clave, cuota);
    try {
      pagina = (await respuesta.json()) as typeof pagina;
    } catch (error) {
      if (error instanceof SyntaxError)
        throw new FalloOag('OAG devolvió una página inválida');
      throw new FalloTransitorioOag(
        'No fue posible leer la página de OAG',
        undefined,
        error,
      );
    }
    if (
      !Array.isArray(pagina?.data) ||
      pagina.data.length > 1000 ||
      (pagina.paging != null &&
        (typeof pagina.paging !== 'object' || Array.isArray(pagina.paging)))
    )
      throw new FalloOag('OAG devolvió una página inválida');
    total += pagina.data.length;
    const informado = pagina.paging?.totalCount;
    if (informado !== undefined) {
      if (
        !Number.isSafeInteger(informado) ||
        informado < 0 ||
        (totalEsperado !== undefined && informado !== totalEsperado)
      )
        throw new FalloOag(
          `OAG devolvió un total de paginación inválido en página ${numeroPagina} (${total} filas acumuladas)`,
        );
      totalEsperado = informado;
    }
    const siguiente = pagina.paging?.next;
    const ultimaPagina = siguiente == null || siguiente === '';
    const paginasInformadas = pagina.paging?.totalPages;
    if (paginasInformadas !== undefined) {
      if (
        !Number.isSafeInteger(paginasInformadas) ||
        paginasInformadas < 0 ||
        (paginasEsperadas !== undefined &&
          paginasInformadas !== paginasEsperadas)
      )
        throw new FalloOag('OAG devolvió un total de páginas inválido');
      paginasEsperadas = paginasInformadas;
    }
    if (
      paginasEsperadas !== undefined &&
      !(
        paginasEsperadas === 0 &&
        numeroPagina === 1 &&
        total === 0 &&
        ultimaPagina
      ) &&
      (numeroPagina > paginasEsperadas ||
        ultimaPagina !== (numeroPagina === paginasEsperadas))
    )
      throw new FalloOag(
        `La paginación de OAG no coincide con el número de páginas informado (${numeroPagina} de ${paginasEsperadas})`,
      );
    if (
      totalEsperado !== undefined &&
      (total > totalEsperado || (ultimaPagina && total !== totalEsperado))
    )
      throw new FalloOag(
        `La paginación de OAG no coincide con el total informado en página ${numeroPagina} (${total} de ${totalEsperado} filas)`,
      );
    if (ultimaPagina) {
      yield { filas: pagina.data as unknown[], cursor: null };
      return;
    }
    const enlace =
      typeof siguiente === 'string' ? URL.parse(siguiente, url) : null;
    const cursor = enlace?.searchParams.get('After');
    const mismoOrigen = enlace?.origin === url.origin;
    const mismaRuta = enlace?.pathname === url.pathname;
    const repetido = Boolean(cursor && cursores.has(cursor));
    if (!cursor || !mismoOrigen || !mismaRuta || repetido)
      throw new FalloOag(
        `OAG devolvió un cursor de paginación inválido en página ${numeroPagina} (${total} filas acumuladas, enlace válido: ${Boolean(enlace)}, mismo origen: ${mismoOrigen}, misma ruta: ${mismaRuta}, After presente: ${Boolean(cursor)}, cursor repetido: ${repetido})`,
      );
    // El proveedor sólo decide el cursor; la consulta y el destino se mantienen fijos.
    cursores.add(cursor);
    yield {
      filas: pagina.data as unknown[],
      cursor,
      totalEsperado,
      paginasEsperadas,
    };
    url.searchParams.set('After', cursor);
  }
}

async function descargarPagina(
  url: URL,
  clave: string,
  cuota?: CuotaOag,
  repeticiones = 0,
): Promise<Response> {
  await aplicarCuota(() => cuota?.reservar());
  let respuesta: Response;
  try {
    respuesta = await fetch(url.toString(), {
      headers: { 'Subscription-Key': clave },
      redirect: 'manual',
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    throw new FalloTransitorioOag(
      'No fue posible obtener la página de OAG',
      undefined,
      error,
    );
  }
  if (respuesta.ok) return respuesta;

  const { status } = respuesta;
  const cabecera = respuesta.headers.get('Retry-After')?.trim();
  await respuesta.body?.cancel().catch(() => undefined);
  if (status === 401 || status === 403)
    throw new CredencialOagRechazada(`OAG respondió HTTP ${status}`);
  if (status === 429 || status >= 500) {
    const ahora = Date.now();
    const fecha = !cabecera
      ? NaN
      : /^\d+$/.test(cabecera)
        ? ahora + Number(cabecera) * 1000
        : Date.parse(cabecera);
    const reintentarDesde = Number.isFinite(fecha)
      ? Math.max(ahora, fecha)
      : undefined;
    if (status === 429) {
      const hasta = reintentarDesde ?? ahora + 2000;
      await aplicarCuota(() => cuota?.pausar(hasta), reintentarDesde);
      if (
        repeticiones < MAX_REPETICIONES_429 &&
        hasta - ahora <= MAX_ESPERA_429_MS
      ) {
        await esperar(Math.max(0, hasta - Date.now()));
        return descargarPagina(url, clave, cuota, repeticiones + 1);
      }
    }
    throw new FalloTransitorioOag(
      status === 429 ? 'Cuota de OAG agotada' : `OAG respondió HTTP ${status}`,
      reintentarDesde,
    );
  }
  throw new FalloOag(`OAG respondió HTTP ${status}`);
}

async function aplicarCuota(
  operar: () => Promise<void> | undefined,
  reintentarDesde?: number,
) {
  try {
    await operar();
  } catch (error) {
    throw new FalloTransitorioOag(
      'No fue posible coordinar la cuota de OAG',
      reintentarDesde,
      error,
    );
  }
}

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

function salidaProgramada(vuelo: VueloOag) {
  const utc = instanteProgramado(vuelo.departure, 'utc');
  const local = instanteProgramado(vuelo.departure, 'local');
  const minutos = (local - utc) / 60_000;
  const desfase =
    Number.isInteger(minutos) && Math.abs(minutos) <= 14 * 60 ? minutos : null;
  return {
    utc,
    desfase,
    fecha:
      desfase === null
        ? vuelo.departure?.date?.local
        : new Date(utc + desfase * 60_000).toISOString().slice(0, 10),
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
  const campoCodigo = consulta.tipoCodigo === 'IATA' ? 'iata' : 'icao';
  const programacion = salidaProgramada(vuelo);
  const fechaVuelo = programacion.fecha;
  const numeroVuelo =
    String(vuelo.flightNumber ?? '') + (vuelo.serviceSuffix ?? '');
  if (
    vuelo.departure?.airport?.[campoCodigo] !== consulta.origenCodigo ||
    vuelo.arrival?.airport?.[campoCodigo] !== consulta.destinoCodigo ||
    typeof fechaVuelo !== 'string' ||
    fechaVuelo.slice(0, 7) !== consulta.periodo ||
    !Number.isFinite(instanteUtc(fechaVuelo + 'T00:00Z')) ||
    !/^\d{1,4}[A-Z]?$/.test(numeroVuelo) ||
    !vuelo.carrier ||
    typeof vuelo.scheduleInstanceKey !== 'string' ||
    !vuelo.scheduleInstanceKey.trim() ||
    vuelo.scheduleInstanceKey.length > 200
  )
    return null;

  const detalles = Array.isArray(vuelo.statusDetails)
    ? vuelo.statusDetails.filter(
        (detalle): detalle is EstadoOag =>
          Boolean(detalle) && typeof detalle === 'object',
      )
    : [];
  const estados = detalles.filter(
    (detalle) => detalle.irregularOperationType !== 'Recovery',
  );
  if (detalles.length && !estados.length) return 'fuera-de-poblacion';
  estados.sort((a, b) => fechaEstado(b) - fechaEstado(a));
  const estado = estados[0];
  const diversion = estados.find(
    (detalle) =>
      detalle.state === 'Diverted' ||
      detalle.irregularOperationType === 'Diversion' ||
      detalle.irregularOperationType === 'Diverted' ||
      Boolean(detalle.diversionAirport),
  );
  const llegadaProgramada = instanteProgramado(vuelo.arrival, 'utc');
  const llegadaReal = primerInstante(
    estados,
    (detalle) => detalle.arrival?.actualTime?.inGate?.utc,
  );
  const horarios: HorariosOperacion = {
    salidaProgramadaUtc: iso(programacion.utc),
    salidaRealUtc: iso(
      primerInstante(
        estados,
        (detalle) => detalle.departure?.actualTime?.outGate?.utc,
      ),
    ),
    llegadaProgramadaUtc: iso(llegadaProgramada),
    llegadaRealUtc: iso(llegadaReal),
    desfaseOrigenMinutos: programacion.desfase,
    evidenciaFecha:
      programacion.desfase === null ? 'fecha-informada' : 'desfase-origen',
  };
  const salida = {
    id: vuelo.scheduleInstanceKey,
    carrier: vuelo.carrier,
    fechaVuelo,
    numeroVuelo,
    revision: estado ? fechaEstado(estado) : 0,
    horarios,
  };
  if (estado?.state === 'Canceled')
    return {
      ...salida,
      estado: 'CANCELLED' as const,
      demoraLlegadaMinutos: null,
    };
  if (diversion && estado?.state === 'InGate')
    return {
      ...salida,
      estado: 'DIVERTED' as const,
      demoraLlegadaMinutos: null,
    };

  if (
    estado?.state === 'InGate' &&
    Number.isFinite(llegadaProgramada) &&
    Number.isFinite(llegadaReal)
  ) {
    // El redondeo hacia arriba conserva el umbral vigente de hasta 15 minutos exactos.
    const demoraLlegadaMinutos = Math.ceil(
      (llegadaReal - llegadaProgramada) / 60_000,
    );
    return { ...salida, estado: 'ARRIVED' as const, demoraLlegadaMinutos };
  }
  if (estado?.state === 'InGate')
    return {
      ...salida,
      estado: 'ARRIVED' as const,
      demoraLlegadaMinutos: null,
    };
  return { ...salida, estado: null, demoraLlegadaMinutos: null };
}

function fechaEstado(estado: EstadoOag) {
  const fecha = instanteUtc(estado.updatedAt);
  return Number.isFinite(fecha) ? fecha : 0;
}
