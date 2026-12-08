import { ErrorIngesta } from '../../../ingesta/aplicacion/causa-fallo.js';
import ExcelJS from 'exceljs';
import { withWorkbookArchive } from './archivo-libro.js';
import type { ProductoEurocontrol } from './fuente-eurocontrol.js';

const DAY_MS = 86_400_000;
const RATIOS = ['ARR_PUN', 'DEP_PUN', 'OPE_SCH'];
const NETWORK_COUNTS = [
  'ARR',
  'DEP',
  'ARR_PUNCTUAL_FLIGHTS',
  'DEP_PUNCTUAL_FLIGHTS',
  'ARR_SCHED_FLIGHTS',
  'DEP_SCHED_FLIGHTS',
  'MISSING_SCHED_FLIGHTS',
  'DEP_NO_OVERFLIGHTS',
];
const STAKEHOLDER_COUNTS = [
  'ARR_PUNCTUAL',
  'DEP_PUNCTUAL',
  'ARR_SCHED',
  'DEP_SCHED',
  'MISSING_SCHED_FLIGHTS',
  'DEP_NO_OVERFLIGHTS',
];
type Period = 'DY' | 'WK' | 'Y2D';

function requiredMetrics(network: boolean, period: Period) {
  if (network) return period === 'DY' ? [...RATIOS, ...NETWORK_COUNTS] : RATIOS;
  const volume = period === 'DY' ? ['ARR', 'DEP'] : ['AVG_ARR', 'AVG_DEP'];
  return [...RATIOS, ...volume, ...STAKEHOLDER_COUNTS];
}

export interface IndicadorNativo {
  ambito: string;
  entidad: string;
  nombre: string;
  granularidad: string;
  desde: string;
  hasta: string;
  valores: Record<string, number | null>;
}
function esValorSimple(
  cell: ExcelJS.CellValue,
): cell is string | number | Date {
  return (
    typeof cell === 'string' || typeof cell === 'number' || cell instanceof Date
  );
}

function value(cell: ExcelJS.CellValue): string | number | Date | null {
  if (cell == null) return null;
  if (esValorSimple(cell)) return cell;
  if (typeof cell === 'object') {
    if ('result' in cell) return value(cell.result ?? null);
    if ('richText' in cell)
      return cell.richText.map((part) => part.text).join('');
    if ('error' in cell) return null;
  }
  throw new ErrorIngesta(
    'FORMATO_INVALIDO',
    'Tipo de celda EUROCONTROL desconocido: ' + JSON.stringify(cell),
  );
}
function date(input: ReturnType<typeof value>): Date {
  const result =
    input instanceof Date
      ? input
      : typeof input === 'number'
        ? new Date(Date.UTC(1899, 11, 30) + input * DAY_MS)
        : new Date(String(input));
  if (
    !Number.isFinite(result.getTime()) ||
    result.getTime() % DAY_MS !== 0 ||
    result.getUTCFullYear() < 2000 ||
    result.getUTCFullYear() > 2100
  )
    throw new ErrorIngesta('FORMATO_INVALIDO', 'Fecha EUROCONTROL inválida');
  return result;
}
/** Un ratio va de 0 a 1; los demás son enteros no negativos (salvo los promedios AVG_). */
function valorIndicadorValido(key: string, n: number) {
  if (!Number.isFinite(n) || n < 0) return false;
  if (RATIOS.includes(key)) return n <= 1;
  return key.startsWith('AVG_') || Number.isInteger(n);
}

function inicioDelPeriodo(day: Date, granularidad: string) {
  const start = new Date(day);
  if (granularidad === 'WK') start.setUTCDate(start.getUTCDate() - 6);
  if (granularidad === 'Y2D') start.setUTCMonth(0, 1);
  return start;
}

function record(
  identidad: Pick<IndicadorNativo, 'ambito' | 'entidad' | 'nombre'>,
  granularidad: string,
  day: Date,
  valores: Record<string, number | null>,
): IndicadorNativo {
  for (const [key, n] of Object.entries(valores))
    if (n !== null && !valorIndicadorValido(key, n))
      throw new ErrorIngesta(
        'FORMATO_INVALIDO',
        `Indicador EUROCONTROL inválido: ${key}`,
      );
  return {
    ...identidad,
    granularidad,
    desde: inicioDelPeriodo(day, granularidad).toISOString().slice(0, 10),
    hasta: day.toISOString().slice(0, 10),
    valores,
  };
}
export function readEurocontrolWorkbook(
  path: string,
  producto: ProductoEurocontrol,
  onBatch: (rows: IndicadorNativo[]) => Promise<void>,
) {
  return withWorkbookArchive(path, (verifiedPath, notices) =>
    readVerifiedWorkbook(verifiedPath, producto, notices, onBatch),
  );
}

const MAX_FILAS_XLSX = 1_000_000;
const MAX_COLUMNAS_XLSX = 100;
const MAX_METADATA = 200;
const TAMANO_LOTE = 1000;
// La red publica filas semanales vacías al inicio de la serie: se toleran en las primeras.
const FILAS_SEMANALES_VACIAS = 6;

type LectorXlsx = ExcelJS.stream.xlsx.WorkbookReader;
type HojaXlsx = LectorXlsx extends AsyncIterable<infer S> ? S : never;
type Campos = Record<string, ReturnType<typeof value>>;

/** Avance sobre una hoja: sus cabeceras, cuántas filas de datos leyó y el último día visto. */
interface EstadoHoja {
  name: string;
  dataSheet: boolean;
  headers: string[];
  rows: number;
  previousDay?: number;
}

/** Métrica del bloque de un período, o null si la columna es de otro período o de identidad. */
function metricaDe(key: string, period: Period, network: boolean) {
  const metric = network
    ? key.endsWith(`_${period}`)
      ? key.slice(0, -period.length - 1)
      : null
    : key.startsWith(`${period}_`)
      ? key.slice(period.length + 1)
      : null;
  if (!metric || ['COUNTRY', 'APT_CODE', 'APT_NAME'].includes(metric))
    return null;
  return metric;
}

function puestoDeRanking(rank: ReturnType<typeof value> | undefined) {
  if (typeof rank !== 'number' || !Number.isInteger(rank) || rank < 1)
    throw new ErrorIngesta(
      'FORMATO_INVALIDO',
      'Puesto de ranking EUROCONTROL inválido',
    );
  return rank;
}

function celdasDe(row: ExcelJS.Row) {
  if (row.number > MAX_FILAS_XLSX || row.cellCount > MAX_COLUMNAS_XLSX)
    throw new ErrorIngesta('FORMATO_INVALIDO', 'Límite de filas/columnas XLSX');
  return Array.from({ length: row.cellCount }, (_, i) =>
    value(row.getCell(i + 1).value),
  );
}

/** Lee un workbook ya verificado: valida cabeceras, cobertura y bloques, y emite lotes. */
class LectorLibro {
  private readonly network: boolean;
  private readonly periods: Period[];
  private readonly required: string[][];
  private readonly metadata: string[][] = [];
  private readonly seen = new Set<string>();
  private stakeholderDay: number | undefined;
  private hasWeeklyCoverage = false;
  private batch: IndicadorNativo[] = [];
  private total = 0;

  constructor(
    producto: ProductoEurocontrol,
    private readonly notices: string[],
    private readonly onBatch: (rows: IndicadorNativo[]) => Promise<void>,
  ) {
    this.network = producto === 'network';
    this.periods = this.network ? ['DY', 'WK'] : ['DY', 'WK', 'Y2D'];
    this.required = this.periods.map((period) =>
      requiredMetrics(this.network, period),
    );
  }

  async leer(path: string) {
    const reader = new ExcelJS.stream.xlsx.WorkbookReader(path, {
      worksheets: 'emit',
      sharedStrings: 'cache',
      styles: 'cache',
      hyperlinks: 'ignore',
    });
    for await (const sheet of reader) await this.leerHoja(sheet);
    return this.cerrar();
  }

  private async leerHoja(sheet: HojaXlsx) {
    const name =
      'name' in sheet && typeof sheet.name === 'string' ? sheet.name : '';
    const hoja: EstadoHoja = {
      name,
      dataSheet: this.network
        ? name === 'Data'
        : name === 'COUNTRY' || name === 'AIRPORT',
      headers: [],
      rows: 0,
    };
    for await (const row of sheet) {
      const cells = celdasDe(row);
      if (!hoja.dataSheet) this.leerAuxiliar(name, cells);
      else if (!hoja.headers.length)
        hoja.headers = this.leerCabecera(name, cells);
      else if (!cells.every((cell) => cell === null))
        await this.leerFila(hoja, cells);
    }
  }

  /** Hojas sin datos: la metodología (Metadata) y el aviso de derechos. */
  private leerAuxiliar(name: string, cells: ReturnType<typeof value>[]) {
    const text = cells
      .map((cell) => (cell == null ? '' : String(cell)))
      .filter(Boolean);
    if (name === 'Metadata' && text.length) {
      if (this.metadata.length >= MAX_METADATA)
        throw new ErrorIngesta('FORMATO_INVALIDO', 'Metadata demasiado grande');
      this.metadata.push(text);
    }
    if (
      name === 'Copyright notice and disclaimer' &&
      text.some((t) => t.trim())
    )
      this.notices.push(text.join('\n'));
  }

  private leerCabecera(name: string, cells: ReturnType<typeof value>[]) {
    const headers = cells.map((c) => String(c ?? '').trim());
    const base = this.network
      ? ['UNIT_CODE', 'DATE']
      : ['RANK', 'LAST_DATA_DAY'];
    const identities =
      name === 'COUNTRY' ? ['COUNTRY'] : ['APT_CODE', 'APT_NAME'];
    const expected = this.periods.flatMap((period, index) =>
      this.network
        ? this.required[index].map((key) => `${key}_${period}`)
        : [...identities, ...this.required[index]].map(
            (key) => `${period}_${key}`,
          ),
    );
    if (
      new Set(headers).size !== headers.length ||
      ![...base, ...expected].every((header) => headers.includes(header))
    )
      throw new ErrorIngesta(
        'FORMATO_INVALIDO',
        `Cabecera EUROCONTROL desconocida: ${name}`,
      );
    return headers;
  }

  private async leerFila(hoja: EstadoHoja, cells: ReturnType<typeof value>[]) {
    const fields: Campos = Object.fromEntries(
      hoja.headers.map((header, i) => [header, cells[i] ?? null]),
    );
    const day = date(fields[this.network ? 'DATE' : 'LAST_DATA_DAY']);
    this.validarDia(hoja, day.getTime());
    hoja.rows++;
    for (const [index, period] of this.periods.entries())
      await this.leerPeriodo(hoja, { fields, day }, index, period);
  }

  /** La red es una serie diaria consecutiva; los rankings comparten un único día de cierre. */
  private validarDia(hoja: EstadoHoja, dia: number) {
    if (
      this.network &&
      hoja.previousDay !== undefined &&
      dia !== hoja.previousDay + DAY_MS
    )
      throw new ErrorIngesta(
        'FORMATO_INVALIDO',
        'Fecha no consecutiva en la cobertura de red EUROCONTROL',
      );
    if (
      !this.network &&
      this.stakeholderDay !== undefined &&
      dia !== this.stakeholderDay
    )
      throw new ErrorIngesta(
        'FORMATO_INVALIDO',
        'Fecha de cierre inconsistente en los rankings EUROCONTROL',
      );
    if (!this.network) this.stakeholderDay = dia;
    hoja.previousDay = dia;
  }

  private async leerPeriodo(
    hoja: EstadoHoja,
    { fields, day }: { fields: Campos; day: Date },
    index: number,
    period: Period,
  ) {
    const { entity, label } = this.entidadDe(hoja.name, fields, period);
    const values = this.valoresDe(fields, period);
    const block = this.required[index].map((key) => values[key]);
    if (this.esSemanaInicialVacia(hoja, period, block)) return;
    if (block.some((value) => value == null))
      throw new ErrorIngesta(
        'FORMATO_INVALIDO',
        `Bloque incompleto EUROCONTROL: ${hoja.name} ${period}`,
      );
    if (!this.network) values.RANK = puestoDeRanking(fields.RANK);
    await this.agregar(
      record(
        {
          ambito: this.network ? 'NETWORK' : hoja.name,
          entidad: entity,
          nombre: label,
        },
        period,
        day,
        values,
      ),
    );
    if (this.network && period === 'WK') this.hasWeeklyCoverage = true;
    this.seen.add(hoja.name);
  }

  private esSemanaInicialVacia(
    hoja: EstadoHoja,
    period: Period,
    block: (number | null | undefined)[],
  ) {
    return (
      this.network &&
      period === 'WK' &&
      !this.hasWeeklyCoverage &&
      hoja.rows <= FILAS_SEMANALES_VACIAS &&
      block.every((value) => value === null)
    );
  }

  private entidadDe(name: string, fields: Campos, period: Period) {
    const entity = this.network
      ? fields.UNIT_CODE
      : fields[`${period}_${name === 'COUNTRY' ? 'COUNTRY' : 'APT_CODE'}`];
    const label =
      this.network || name === 'COUNTRY'
        ? entity
        : fields[`${period}_APT_NAME`];
    if (
      typeof entity !== 'string' ||
      !entity.trim() ||
      typeof label !== 'string' ||
      !label.trim()
    )
      throw new ErrorIngesta('FORMATO_INVALIDO', 'Entidad EUROCONTROL ausente');
    return { entity, label };
  }

  private valoresDe(fields: Campos, period: Period) {
    const values: Record<string, number | null> = {};
    for (const [key, raw] of Object.entries(fields)) {
      const metric = metricaDe(key, period, this.network);
      if (!metric) continue;
      if (raw !== null && typeof raw !== 'number')
        throw new ErrorIngesta(
          'FORMATO_INVALIDO',
          `Valor EUROCONTROL no numérico: ${key}`,
        );
      values[metric] = raw;
    }
    return values;
  }

  private async agregar(row: IndicadorNativo) {
    this.batch.push(row);
    this.total++;
    if (this.batch.length === TAMANO_LOTE) {
      await this.onBatch(this.batch);
      this.batch = [];
    }
  }

  private async cerrar() {
    if (this.network && !this.hasWeeklyCoverage)
      throw new ErrorIngesta(
        'FORMATO_INVALIDO',
        'Cobertura semanal EUROCONTROL ausente',
      );
    if (this.batch.length) await this.onBatch(this.batch);
    if (
      !this.total ||
      !this.metadata.length ||
      !this.notices.length ||
      !this.cubreHojas()
    )
      throw new ErrorIngesta(
        'FORMATO_INVALIDO',
        'Workbook EUROCONTROL incompleto: datos, metodología o atribución ausentes',
      );
    return {
      total: this.total,
      metadata: this.metadata,
      aviso: this.notices.join('\n\n'),
    };
  }

  private cubreHojas() {
    return this.network
      ? this.seen.has('Data')
      : this.seen.has('COUNTRY') && this.seen.has('AIRPORT');
  }
}

function readVerifiedWorkbook(
  path: string,
  producto: ProductoEurocontrol,
  notices: string[],
  onBatch: (rows: IndicadorNativo[]) => Promise<void>,
) {
  return new LectorLibro(producto, notices, onBatch).leer(path);
}
