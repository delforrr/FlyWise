import { createReadStream } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AdaptadorVra } from './adaptador-vra.js';
import { instanteVra, normalizarVra } from './operacion-vra.js';

const FIXTURE = fileURLToPath(
  new URL('../../../../test/fixtures/anac-brasil/vra-mes.csv', import.meta.url),
);

async function leer() {
  let bytes = 0;
  const filas = [];
  for await (const { filas: lote } of new AdaptadorVra().leerLotes({
    periodo: '2026-10',
    source: createReadStream(FIXTURE),
    registrarBytes: (chunk) => (bytes += Buffer.byteLength(chunk)),
  }))
    filas.push(...lote);
  return { filas, bytes };
}

describe('AdaptadorVra', () => {
  it('saltea la línea de actualización y lee el CSV con punto y coma', async () => {
    const { filas, bytes } = await leer();
    expect(bytes).toBeGreaterThan(0);
    expect(filas).toHaveLength(8);
    const operaciones = filas.flatMap((f) =>
      f.tipo === 'operacion' ? [f.operacion] : [],
    );
    expect(operaciones.map((o) => o.identidad)).toEqual([
      '2026-10-15:GLO:1695:SBUL:SBGL:20:00',
      '2026-10-05:TAP:5:LPPT:SBSG:13:40',
      '2026-10-30:AZU:4994:SBRF:SBJU:22:00',
      '2026-10-31:AZU:8700:SBKP:KFLL:23:30',
    ]);
  });

  it('pasa la hora de Brasília a UTC y calcula la demora de llegada', async () => {
    const { filas } = await leer();
    const [goles, tap, cancelado, nocturno] = filas.flatMap((f) =>
      f.tipo === 'operacion' ? [f.operacion] : [],
    );
    expect(goles).toMatchObject({
      estado: 'ARRIVED',
      demoraLlegadaMinutos: -7,
      empresaIcao: 'GLO',
      horarios: {
        salidaProgramadaUtc: '2026-10-15T23:00:00.000Z',
        llegadaRealUtc: '2026-10-16T00:18:00.000Z',
        evidenciaFecha: 'fecha-informada',
      },
    });
    expect(tap).toMatchObject({ numeroVuelo: '5', demoraLlegadaMinutos: 4 });
    expect(cancelado).toMatchObject({
      estado: 'CANCELLED',
      demoraLlegadaMinutos: null,
      horarios: { salidaRealUtc: null },
    });
    // La fecha del vuelo es la de la partida prevista, aunque llegue al mes siguiente.
    expect(nocturno).toMatchObject({
      fechaVuelo: '2026-10-31',
      demoraLlegadaMinutos: 30,
    });
  });

  it('descarta carga, no programados, otro mes y fechas mal formadas con su causa', async () => {
    const { filas } = await leer();
    expect(
      filas.flatMap((f) =>
        f.tipo === 'descarte' ? [[f.causa, f.motivo]] : [],
      ),
    ).toEqual([
      ['elegibilidad', 'Línea de carga o no regular'],
      ['elegibilidad', 'Vuelo que no toca Brasil'],
      ['elegibilidad', 'Fecha fuera del mes seleccionado'],
      ['formato', 'Fecha y hora inválidas'],
    ]);
  });
});

describe('normalizarVra', () => {
  const base = {
    'ICAO Empresa Aérea': 'GLO',
    'Número Voo': '1695',
    'Código Tipo Linha': 'N',
    'ICAO Aeródromo Origem': 'SBUL',
    'ICAO Aeródromo Destino': 'SBGL',
    'Partida Prevista': '2026-10-15 20:00:00',
    'Partida Real': 'null',
    'Chegada Prevista': '2026-10-15 21:25:00',
    'Chegada Real': 'null',
    'Situação Voo': 'REALIZADO',
  };

  it('valida identidades, extremos y situación', () => {
    expect(
      normalizarVra({ ...base, 'ICAO Empresa Aérea': 'G1' }, '2026-10', 1),
    ).toEqual({
      causa: 'identidad',
      motivo: 'Código ICAO de empresa inválido',
    });
    expect(
      normalizarVra(
        { ...base, 'ICAO Aeródromo Destino': 'SBUL' },
        '2026-10',
        1,
      ),
    ).toMatchObject({
      motivo: 'Extremos idénticos',
    });
    expect(
      normalizarVra({ ...base, 'Situação Voo': 'DESVIADO' }, '2026-10', 1),
    ).toMatchObject({
      causa: 'elegibilidad',
    });
    expect(
      normalizarVra({ ...base, 'Número Voo': 'Z9350' }, '2026-10', 1),
    ).toMatchObject({ numeroVuelo: 'Z9350' });
    expect(
      normalizarVra({ ...base, 'Número Voo': '12-3' }, '2026-10', 1),
    ).toMatchObject({ causa: 'formato' });
    // Realizado sin llegada real: se acepta sin demora.
    expect(normalizarVra(base, '2026-10', 1)).toMatchObject({
      estado: 'ARRIVED',
      demoraLlegadaMinutos: null,
    });
  });

  it('solo acepta vuelos que salen de Brasil o llegan ahí, con horario previsto', () => {
    const tramo = (origen: string, destino: string, cambios = {}) =>
      normalizarVra(
        {
          ...base,
          'ICAO Aeródromo Origem': origen,
          'ICAO Aeródromo Destino': destino,
          ...cambios,
        },
        '2026-10',
        1,
      );
    expect(tramo('SAEZ', 'LEMD')).toEqual({
      causa: 'elegibilidad',
      motivo: 'Vuelo que no toca Brasil',
    });
    expect(tramo('SAEZ', 'SNBR')).toMatchObject({ destinoIcao: 'SNBR' });
    expect(tramo('SBGR', 'LEMD')).toMatchObject({ origenIcao: 'SBGR' });
    expect(tramo('SBGR', 'LEMD', { 'Partida Prevista': 'null' })).toMatchObject(
      { motivo: 'Vuelo sin horario previsto' },
    );
  });

  it('rechaza fechas imposibles y acepta la fracción de segundos', () => {
    expect(instanteVra('2026-04-31 10:00:00')).toBe('invalido');
    expect(instanteVra('2026-10-16 07:15:00.100000000')).toMatchObject({
      local: '2026-10-16',
    });
    expect(instanteVra('null')).toBeNull();
  });
});
