import { prepararPublicacionOag } from './preparar-publicacion-oag.js';

it('prepara vuelos sin estado ni demora para persistirlos', () => {
  const vuelo = {
    id: 'vuelo',
    aerolineaId: 'operadora',
    fechaVuelo: '2026-10-01',
    numeroVuelo: '1',
    revision: 0,
    horarios: {
      salidaProgramadaUtc: null,
      salidaRealUtc: null,
      llegadaProgramadaUtc: null,
      llegadaRealUtc: null,
      desfaseOrigenMinutos: null,
      evidenciaFecha: 'fecha-informada',
    },
    estado: null,
    demoraLlegadaMinutos: null,
  } as const;

  expect(
    prepararPublicacionOag([vuelo], {
      origenId: 'origen',
      destinoId: 'destino',
    }),
  ).toEqual([
    expect.objectContaining({ estado: 'UNKNOWN', demoraLlegadaMinutos: null }),
  ]);
});
