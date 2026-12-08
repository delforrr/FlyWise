import { jest } from '@jest/globals';
import type { AdaptadorOperaciones } from '../../../ingesta/aplicacion/adaptador-operaciones.js';
import type {
  AlcanceOag,
  AvanceOag,
  CursorOag,
  LecturaOag,
  OperacionOag,
  ProgresoOag,
  TramoLeido,
  TramoOag,
} from './alcance-oag.js';
import { CargarOag } from './cargar-oag.js';
import { PresupuestoOagAgotado } from './presupuesto-oag.js';
import type { ProgresoTramosOag } from './progreso-tramos-oag.js';
import type { RepositorioCargaOag } from './repositorio-carga-oag.js';

const tramo = (codigo: string): TramoOag => ({
  origenId: `id-${codigo}`,
  destinoId: 'id-COR',
  periodo: '2026-11',
  origenCodigo: codigo,
  destinoCodigo: 'COR',
  tipoCodigo: 'IATA',
});

function vuelo(dia: number, carrier = { iata: 'AR' }): OperacionOag {
  const fecha = `2026-11-${String(dia).padStart(2, '0')}`;
  return {
    id: `${carrier.iata}-${dia}`,
    carrier,
    fechaVuelo: fecha,
    numeroVuelo: String(dia),
    revision: 0,
    horarios: {
      salidaProgramadaUtc: null,
      salidaRealUtc: null,
      llegadaProgramadaUtc: null,
      llegadaRealUtc: null,
      desfaseOrigenMinutos: null,
      evidenciaFecha: 'fecha-informada',
    },
    estado: 'ARRIVED',
    demoraLlegadaMinutos: 0,
  };
}

/**
 * Cada tramo tiene dos páginas de dos vuelos; el presupuesto alcanza para `llamadas`
 * páginas en total y después falla como OAG sin cuota.
 */
function adaptadorConPresupuesto(llamadas: number) {
  let restantes = llamadas;
  const adaptador: AdaptadorOperaciones<LecturaOag, OperacionOag, CursorOag> = {
    async *leerLotes({ cursores }) {
      for (let pagina = cursores.length; pagina < 2; pagina++) {
        if (restantes-- <= 0) throw new PresupuestoOagAgotado();
        await Promise.resolve();
        yield {
          filas: [
            { tipo: 'operacion', operacion: vuelo(pagina * 2 + 1) },
            {
              tipo: 'operacion',
              operacion: vuelo(pagina * 2 + 2, { iata: 'ZZ' }),
            },
          ],
          cursor:
            pagina === 0
              ? {
                  valor: 'c1',
                  totalEsperado: 4,
                  paginasEsperadas: 2,
                  limitePagina: 2,
                }
              : null,
        };
      }
    },
  };
  return adaptador;
}

function repositorio() {
  const guardados: TramoLeido[][] = [];
  const repo: RepositorioCargaOag = {
    // ZZ no está en el catálogo: sus filas se descartan por aerolínea.
    resolverAerolinea: ({ iata }) =>
      Promise.resolve(iata === 'AR' ? 'aerolinea-ar' : null),
    guardar: (_id, _intento, tramos) => {
      guardados.push(tramos);
      return Promise.resolve();
    },
  };
  return { repo, guardados };
}

const alcance: AlcanceOag = {
  ...tramo('AEP'),
  otrosTramos: [tramo('EZE'), tramo('MDZ')],
};
const progreso = (): ProgresoOag => ({ total: 0, descartadas: 0, paginas: 0 });

describe('Carga OAG con presupuesto mensual', () => {
  it('publica lo leído: el tramo cortado queda parcial y el resto sin cuota', async () => {
    const { repo, guardados } = repositorio();
    const informes: ProgresoTramosOag[] = [];
    await new CargarOag(adaptadorConPresupuesto(3), repo).ejecutar(
      { id: 'e', intento: 1 },
      alcance,
      progreso(),
      {
        guardar: () => Promise.resolve(),
        informar: (vista) => {
          informes.push(structuredClone(vista));
          return Promise.resolve();
        },
      },
    );
    const [tramos] = guardados;
    expect(tramos.map(({ informe }) => informe.estado)).toEqual([
      'completo',
      'parcial',
      'sin-cuota',
    ]);
    expect(tramos[0].informe).toMatchObject({
      paginas: 2,
      filas: 4,
      filasEsperadas: 4,
      descartadas: 2,
      hasta: '2026-11-03',
      aerolineas: {
        AR: { filas: 2, descartadas: 0 },
        ZZ: { filas: 0, descartadas: 2 },
      },
    });
    expect(tramos[1].informe).toMatchObject({
      paginas: 1,
      paginasEsperadas: 2,
      filas: 2,
      filasEsperadas: 4,
      hasta: '2026-11-01',
    });
    expect(tramos[1].observaciones).toHaveLength(1);
    expect(tramos[2].observaciones).toEqual([]);
    expect(informes[0].tramos.map(({ estado }) => estado)).toEqual([
      'pendiente',
      'pendiente',
      'pendiente',
    ]);
    expect(informes.some((vista) => vista.tramos[0].estado === 'leyendo')).toBe(
      true,
    );
    expect(informes.at(-1)?.tramos.map(({ estado }) => estado)).toEqual([
      'completo',
      'parcial',
      'sin-cuota',
    ]);
  });

  it('falla por cuota si no llegó a leer ningún tramo', async () => {
    const { repo, guardados } = repositorio();
    const informar = jest.fn(() => Promise.resolve());
    await expect(
      new CargarOag(adaptadorConPresupuesto(0), repo).ejecutar(
        { id: 'e', intento: 1 },
        alcance,
        progreso(),
        { guardar: () => Promise.resolve(), informar },
      ),
    ).rejects.toBeInstanceOf(PresupuestoOagAgotado);
    expect(guardados).toEqual([]);
  });

  it('sin presupuesto cortado, todos los tramos terminan completos', async () => {
    const { repo, guardados } = repositorio();
    await new CargarOag(adaptadorConPresupuesto(6), repo).ejecutar(
      { id: 'e', intento: 1 },
      alcance,
      progreso(),
      { guardar: () => Promise.resolve() },
    );
    expect(guardados[0].map(({ informe }) => informe.estado)).toEqual([
      'completo',
      'completo',
      'completo',
    ]);
  });
});

describe('Carga OAG ante fallos', () => {
  const fallo = new Error('tramo roto');
  /** Un vuelo por tramo; los códigos de `rotos` fallan. */
  function adaptadorCon(...rotos: string[]) {
    const leidos: string[] = [];
    const adaptador: AdaptadorOperaciones<LecturaOag, OperacionOag, CursorOag> =
      {
        async *leerLotes({ consulta }) {
          const { origenCodigo } = consulta;
          leidos.push(origenCodigo);
          await Promise.resolve();
          if (rotos.includes(origenCodigo)) throw fallo;
          yield {
            filas: [{ tipo: 'operacion', operacion: vuelo(1) }],
            cursor: null,
          };
        },
      };
    return { adaptador, leidos };
  }

  async function cargar(
    rotos: string[],
    accion: 'saltar' | 'cortar' | 'propagar',
    anterior?: AvanceOag,
  ) {
    const { adaptador, leidos } = adaptadorCon(...rotos);
    const { repo, guardados } = repositorio();
    const avances: AvanceOag[] = [];
    const resultado = new CargarOag(adaptador, repo).ejecutar(
      { id: 'e', intento: 1 },
      alcance,
      progreso(),
      {
        anterior,
        guardar: (avance) => {
          avances.push(structuredClone(avance));
          return Promise.resolve();
        },
        alFallar: () => accion,
      },
    );
    await resultado.catch(() => undefined);
    const estados = guardados[0]?.map(({ informe }) => informe.estado);
    return { resultado, estados, leidos, avances };
  }

  it('salta el tramo que falla y sigue con los demás', async () => {
    const { estados } = await cargar(['EZE'], 'saltar');
    expect(estados).toEqual(['completo', 'interrumpido', 'completo']);
  });

  it('al cortar publica lo completo sin llamar por el resto', async () => {
    const { estados, leidos } = await cargar(['EZE'], 'cortar');
    expect(estados).toEqual(['completo', 'interrumpido', 'interrumpido']);
    expect(leidos).toEqual(['AEP', 'EZE']);
  });

  it('reanuda leyendo solo los tramos que faltan', async () => {
    const { avances } = await cargar(['EZE'], 'saltar');
    const { estados, leidos } = await cargar([], 'saltar', avances.at(-1));
    expect(leidos).toEqual(['EZE']);
    expect(estados).toEqual(['completo', 'completo', 'completo']);
  });

  it('falla si no quedó nada para publicar', async () => {
    const { resultado } = await cargar(['AEP', 'EZE', 'MDZ'], 'saltar');
    await expect(resultado).rejects.toBe(fallo);
  });

  it('propaga el error si debe reintentarlo la cola', async () => {
    const { resultado, estados } = await cargar(['EZE'], 'propagar');
    await expect(resultado).rejects.toBe(fallo);
    expect(estados).toBeUndefined();
  });
});

describe('Carga OAG detenida por el administrador', () => {
  async function cargar(detenida: () => boolean, anterior?: AvanceOag) {
    const adaptador = adaptadorConPresupuesto(6);
    const leer = jest.spyOn(adaptador, 'leerLotes');
    const { repo, guardados } = repositorio();
    const avances: AvanceOag[] = [];
    await new CargarOag(adaptador, repo).ejecutar(
      { id: 'e', intento: 1 },
      alcance,
      progreso(),
      {
        anterior,
        guardar: (avance) => {
          avances.push(structuredClone(avance));
          return Promise.resolve();
        },
        detenida: () => Promise.resolve(detenida()),
      },
    );
    const estados = guardados[0].map(({ informe }) => informe.estado);
    return { estados, tramos: guardados[0], leer, avances };
  }

  it('deja de leer y publica lo que había', async () => {
    let consultas = 0;
    // La primera consulta es antes de leer; la segunda, tras la primera página.
    const { estados, tramos, leer } = await cargar(() => ++consultas > 1);
    expect(estados).toEqual(['parcial', 'interrumpido', 'interrumpido']);
    expect(tramos[0].observaciones).toHaveLength(1);
    expect(leer).toHaveBeenCalledTimes(1);
  });

  it('en una carga en espera publica sin llamar a OAG', async () => {
    let consultas = 0;
    const { avances } = await cargar(() => ++consultas > 1);
    const { estados, tramos, leer } = await cargar(() => true, avances[0]);
    expect(estados).toEqual(['parcial', 'interrumpido', 'interrumpido']);
    expect(tramos[0].observaciones).toHaveLength(1);
    expect(leer).not.toHaveBeenCalled();
  });
});

describe('Carga OAG por muestra', () => {
  it('abandona el tramo sin vuelos medibles y no guarda ninguno', async () => {
    let paginas = 0;
    const adaptador: AdaptadorOperaciones<LecturaOag, OperacionOag, CursorOag> =
      {
        async *leerLotes() {
          for (const valor of ['f1', 'f2', null]) {
            paginas++;
            await Promise.resolve();
            yield {
              filas: [
                {
                  tipo: 'operacion',
                  operacion: { ...vuelo(paginas), estado: 'UNKNOWN' },
                },
              ],
              cursor: valor ? { valor, limitePagina: 10 } : null,
            };
          }
        },
      };
    const { repo, guardados } = repositorio();
    await new CargarOag(adaptador, repo).ejecutar(
      { id: 'ejecucion', intento: 1 },
      { ...tramo('EZE'), fechas: ['2026-11-01', '2026-11-11', '2026-11-21'] },
      progreso(),
      { guardar: () => Promise.resolve() },
    );

    expect(paginas).toBe(1);
    expect(guardados[0][0].informe.estado).toBe('sin-datos');
    expect(guardados[0][0].observaciones).toEqual([]);
  });
});
