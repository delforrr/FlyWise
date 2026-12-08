import {
  consultarContextoRuta,
  type LecturaContextoRuta,
} from './contexto-ruta.js';

const consulta = { origenId: 'a', destinoId: 'b' };
const indicador = {
  aeropuerto: 'ZZZZ',
  desde: '2026-10-14',
  hasta: '2026-10-20',
  puntualidadLlegada: 82,
  nombre: 'Madrid',
  puntualidadSalida: null,
  llegadasPorDia: null,
  programacionOperada: null,
};

function lectura(meses: (string | undefined)[]): LecturaContextoRuta {
  return {
    actividadMensual: () => Promise.resolve(null),
    puntualidadAeropuertos: (_ids, mes) => {
      meses.push(mes);
      return Promise.resolve(mes ? [] : [indicador]);
    },
  };
}

describe('Contexto de ruta', () => {
  it('sin período usa lo último publicado', async () => {
    const meses: (string | undefined)[] = [];
    await expect(
      consultarContextoRuta(lectura(meses), consulta),
    ).resolves.toEqual({ actividad: null, indicadores: [indicador] });
    expect(meses).toEqual([undefined]);
  });

  it('sin datos del mes pedido recurre a lo último publicado', async () => {
    const meses: (string | undefined)[] = [];
    const resultado = await consultarContextoRuta(lectura(meses), {
      ...consulta,
      periodo: '2026-11',
    });
    expect(resultado.indicadores).toEqual([indicador]);
    expect(meses).toEqual(['2026-11-01', undefined]);
  });
});
