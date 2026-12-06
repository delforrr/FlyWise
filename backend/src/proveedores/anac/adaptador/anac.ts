export interface MovimientoAnac {
  numeroFila: number;
  fechaUtc: string;
  movimiento: 'DESPEGUE' | 'ATERRIZAJE';
  aeropuerto: string;
  origen: string;
  destino: string;
  operador: string;
  clase: string;
  clasificacion: string;
  calidad: string;
}

export const ANAC_HEADERS = [
  'Fecha UTC',
  'Hora UTC',
  'Clase de Vuelo (todos los vuelos)',
  'Clasificación Vuelo',
  'Tipo de Movimiento',
  'Aeropuerto',
  'Origen / Destino',
  'Aerolinea Nombre',
  'Calidad dato',
];

export function cabeceraAnac(input: string) {
  const header = input.replace(/^\uFEFF/, '').trim();
  return header === 'Aerolínea Nombre' ? 'Aerolinea Nombre' : header;
}

export function fechaUtcAnac(value: string) {
  const parts = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!parts) return undefined;
  const date = `${parts[3]}-${parts[2]}-${parts[1]}`;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === date
    ? date
    : undefined;
}

/** Hora UTC "H:MM" del movimiento, validada en rango; falla si no es una hora real. */
function horaUtc(texto: string) {
  const time = /^(\d{1,2}):(\d{2})$/.exec(texto);
  if (!time || Number(time[1]) > 23 || Number(time[2]) > 59)
    throw new Error('Hora UTC inválida');
  return `${time[1].padStart(2, '0')}:${time[2]}:00Z`;
}

function tipoDeMovimiento(texto: string) {
  const movimiento = texto.toUpperCase();
  if (movimiento !== 'DESPEGUE' && movimiento !== 'ATERRIZAJE')
    throw new Error('Tipo de movimiento desconocido');
  return movimiento;
}

export function normalizarMovimiento(
  row: Record<string, string>,
  numeroFila: number,
  date: string,
): MovimientoAnac {
  const field = (name: string) => (row[name] ?? '').trim();
  const fechaUtc = `${date}T${horaUtc(field('Hora UTC'))}`;
  const movimiento = tipoDeMovimiento(field('Tipo de Movimiento'));
  const aeropuerto = field('Aeropuerto').toUpperCase();
  const otro = field('Origen / Destino').toUpperCase();
  const operador = field('Aerolinea Nombre');
  const clasificacion = field('Clasificación Vuelo');
  if (!aeropuerto || !otro || !operador || !clasificacion)
    throw new Error(
      'Movimiento sin aeropuerto, extremo, operador o clasificación',
    );
  const despegue = movimiento === 'DESPEGUE';
  return {
    numeroFila,
    fechaUtc,
    movimiento,
    aeropuerto,
    origen: despegue ? aeropuerto : otro,
    destino: despegue ? otro : aeropuerto,
    operador,
    clase: field('Clase de Vuelo (todos los vuelos)'),
    clasificacion,
    calidad: field('Calidad dato') || 'No informada',
  };
}
