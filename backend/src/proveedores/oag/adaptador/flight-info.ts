import { diasDelMes } from '../../../operaciones/dominio/periodos.js';
import { FalloOag, type ConsultaOag } from '../aplicacion/alcance-oag.js';
import { esFranja, salidasDeMuestra } from '../aplicacion/muestra-oag.js';
import { descargarPagina, type ControlesDescargaOag } from './descarga-oag.js';
import { FalloTransitorioOag } from './errores-oag.js';

export {
  CredencialOagRechazada,
  describirCausaOag,
  FalloTransitorioOag,
} from './errores-oag.js';
export type { ControlesDescargaOag, CuotaOag } from './descarga-oag.js';
export { normalizarVueloOag } from './normalizar-vuelo-oag.js';

export const OAG_ENDPOINT = 'https://api.oag.com/flight-instances';
export const OAG_CLAVE_ENTORNO = 'OAG_SUBSCRIPTION_KEY';
export const OAG_LIMITE_PREVIO = 10;

type PaginaOag = {
  data: unknown[];
  paging?: {
    next?: string | null;
    totalCount?: number;
    totalPages?: number;
  };
};

const MAX_FILAS_PAGINA = 1000;

function esPaginaValida(pagina: unknown): pagina is PaginaOag {
  const { data, paging } = (pagina ?? {}) as Record<string, unknown>;
  if (!Array.isArray(data) || data.length > MAX_FILAS_PAGINA) return false;
  return (
    paging == null || (typeof paging === 'object' && !Array.isArray(paging))
  );
}

async function leerPagina(respuesta: Response): Promise<PaginaOag> {
  let pagina: unknown;
  try {
    pagina = await respuesta.json();
  } catch (error) {
    if (error instanceof SyntaxError)
      throw new FalloOag('OAG devolvió una página inválida');
    throw new FalloTransitorioOag(
      'No fue posible leer la página de OAG',
      undefined,
      error,
    );
  }
  if (!esPaginaValida(pagina))
    throw new FalloOag('OAG devolvió una página inválida');
  return pagina;
}

const mesDe = ({ periodo }: ConsultaOag) =>
  `${periodo}-01/${periodo}-${diasDelMes(periodo)}`;

function urlConsulta(
  consulta: ConsultaOag,
  limitePagina: number,
  salida = mesDe(consulta),
) {
  const url = new URL(OAG_ENDPOINT);
  url.search = new URLSearchParams({
    version: 'v2',
    DepartureAirport: consulta.origenCodigo,
    ArrivalAirport: consulta.destinoCodigo,
    DepartureDateTime: salida,
    CodeType: consulta.tipoCodigo,
    Content: 'Status',
    Codeshare: 'Operating',
    ServiceType: 'Passenger',
    Limit: String(limitePagina),
  }).toString();
  return url;
}

const haySiguiente = ({ paging }: PaginaOag) => Boolean(paging?.next);

/** Totales que OAG informa y que deben mantenerse coherentes entre páginas y con lo recibido. */
class ControlPaginacion {
  total: number;

  constructor(
    filasPrevias: number,
    public totalEsperado?: number,
    public paginasEsperadas?: number,
  ) {
    this.total = filasPrevias;
  }

  /** Registra la página y devuelve si es la última. */
  registrar(pagina: PaginaOag, numeroPagina: number) {
    this.total += pagina.data.length;
    this.validarTotal(pagina.paging?.totalCount, numeroPagina);
    const ultima = !haySiguiente(pagina);
    this.validarPaginas(pagina.paging?.totalPages);
    this.validarSerie(numeroPagina, ultima);
    this.validarAcumulado(numeroPagina, ultima);
    return ultima;
  }

  private validarTotal(informado: number | undefined, numeroPagina: number) {
    if (informado === undefined) return;
    if (
      !Number.isSafeInteger(informado) ||
      informado < 0 ||
      (this.totalEsperado !== undefined && informado !== this.totalEsperado)
    )
      throw new FalloOag(
        `OAG devolvió un total de paginación inválido en página ${numeroPagina} (${this.total} filas acumuladas)`,
      );
    this.totalEsperado = informado;
  }

  private validarPaginas(informadas: number | undefined) {
    if (informadas === undefined) return;
    if (
      !Number.isSafeInteger(informadas) ||
      informadas < 0 ||
      (this.paginasEsperadas !== undefined &&
        informadas !== this.paginasEsperadas)
    )
      throw new FalloOag('OAG devolvió un total de páginas inválido');
    this.paginasEsperadas = informadas;
  }

  /** Solo la última página puede ser la número `paginasEsperadas`; una serie vacía tiene 0 páginas. */
  private validarSerie(numeroPagina: number, ultima: boolean) {
    const esperadas = this.paginasEsperadas;
    if (esperadas === undefined) return;
    const serieVacia =
      esperadas === 0 && numeroPagina === 1 && this.total === 0 && ultima;
    if (
      !serieVacia &&
      (numeroPagina > esperadas || ultima !== (numeroPagina === esperadas))
    )
      throw new FalloOag(
        `La paginación de OAG no coincide con el número de páginas informado (${numeroPagina} de ${esperadas})`,
      );
  }

  private validarAcumulado(numeroPagina: number, ultima: boolean) {
    const esperado = this.totalEsperado;
    if (esperado === undefined) return;
    if (this.total > esperado || (ultima && this.total !== esperado))
      throw new FalloOag(
        `La paginación de OAG no coincide con el total informado en página ${numeroPagina} (${this.total} de ${esperado} filas)`,
      );
  }
}

/** Cursor de la página siguiente: debe apuntar a la misma consulta y no repetirse. */
function cursorSiguiente(
  siguiente: unknown,
  url: URL,
  cursores: Set<string>,
  contexto: { numeroPagina: number; total: number },
) {
  const enlace =
    typeof siguiente === 'string' ? URL.parse(siguiente, url) : null;
  const cursor = enlace?.searchParams.get('After');
  const mismoOrigen = enlace?.origin === url.origin;
  const mismaRuta = enlace?.pathname === url.pathname;
  const repetido = Boolean(cursor && cursores.has(cursor));
  if (!cursor || !mismoOrigen || !mismaRuta || repetido)
    throw new FalloOag(
      `OAG devolvió un cursor de paginación inválido en página ${contexto.numeroPagina} (${contexto.total} filas acumuladas, enlace válido: ${Boolean(enlace)}, mismo origen: ${mismoOrigen}, misma ruta: ${mismaRuta}, After presente: ${Boolean(cursor)}, cursor repetido: ${repetido})`,
    );
  return cursor;
}

/** Desde dónde seguir una lectura interrumpida y con qué límites. */
export interface ContinuacionPaginas extends ControlesDescargaOag {
  cursores?: string[];
  filas?: number;
  totalEsperado?: number;
  paginasEsperadas?: number;
  limitePagina?: number;
}

/**
 * Una página por fecha de la muestra, sin seguir la paginación. Cuando un día no entra en
 * la página, las fechas que faltan se leen desde más tarde. El cursor son las salidas que
 * tocan a continuación, así reanudar conserva la franja.
 */
export async function* paginasMuestraOag(
  consulta: ConsultaOag & { fechas: string[] },
  clave: string,
  continuacion: ContinuacionPaginas = {},
) {
  const { fechas } = consulta;
  const { cursores = [], limitePagina = OAG_LIMITE_PREVIO } = continuacion;
  let salidas = cursores.at(-1) ?? fechas[0];
  let diaEnUnaPagina = !esFranja(salidas);
  for (let indice = cursores.length; indice < fechas.length; indice++) {
    const url = urlConsulta(consulta, limitePagina, salidas);
    const pagina = await leerPagina(
      await descargarPagina(url, clave, continuacion),
    );
    diaEnUnaPagina &&= !haySiguiente(pagina);
    const siguiente = indice + 1;
    const quedan = siguiente < fechas.length;
    if (quedan)
      salidas = salidasDeMuestra(fechas[siguiente], siguiente, diaEnUnaPagina);
    yield {
      filas: pagina.data,
      cursor: quedan ? salidas : null,
      totalEsperado: undefined,
      paginasEsperadas: fechas.length,
    };
  }
}

export async function* paginasOag(
  consulta: ConsultaOag,
  clave: string,
  continuacion: ContinuacionPaginas = {},
) {
  const { cursores: previos = [], limitePagina = OAG_LIMITE_PREVIO } =
    continuacion;
  const url = urlConsulta(consulta, limitePagina);
  const cursores = new Set(previos);
  if (previos.length)
    url.searchParams.set('After', previos[previos.length - 1]);
  const control = new ControlPaginacion(
    continuacion.filas ?? 0,
    continuacion.totalEsperado,
    continuacion.paginasEsperadas,
  );
  for (;;) {
    const numeroPagina = cursores.size + 1;
    const pagina = await leerPagina(
      await descargarPagina(url, clave, continuacion),
    );
    if (control.registrar(pagina, numeroPagina)) {
      yield { filas: pagina.data, cursor: null };
      return;
    }
    const cursor = cursorSiguiente(pagina.paging?.next, url, cursores, {
      numeroPagina,
      total: control.total,
    });
    // El proveedor sólo decide el cursor; la consulta y el destino se mantienen fijos.
    cursores.add(cursor);
    yield {
      filas: pagina.data,
      cursor,
      totalEsperado: control.totalEsperado,
      paginasEsperadas: control.paginasEsperadas,
    };
    url.searchParams.set('After', cursor);
  }
}
