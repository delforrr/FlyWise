import { rankearEscalas, type CandidataEscala } from './escalas.js';

const candidata = (
  iata: string,
  otps: [number, number] | null,
  distancias: [number, number] = [500, 500],
): CandidataEscala => ({
  escala: { id: iata, iata, nombre: iata, ciudad: null, pais: 'Argentina' },
  distanciaPrimerTramoKm: distancias[0],
  distanciaSegundoTramoKm: distancias[1],
  primerTramo: otps && { puntuales: otps[0], elegibles: 100, vuelos: 100 },
  segundoTramo: otps && { puntuales: otps[1], elegibles: 100, vuelos: 100 },
});

describe('rankearEscalas', () => {
  it('combina los tramos como producto de sus OTP-15', () => {
    const [conexion] = rankearEscalas([candidata('COR', [90, 80])], 5);
    expect(conexion.otp15Combinado).toBe(72);
    expect(conexion.tramos.map((t) => t.nivel)).toEqual(['ALTA', 'MEDIA']);
    expect(conexion.distanciaKm).toBe(1000);
  });

  it('ordena por OTP combinado y deja al final las conexiones sin métrica', () => {
    const orden = rankearEscalas(
      [
        candidata('SIN', null, [100, 100]),
        candidata('MED', [80, 80]),
        candidata('ALT', [95, 95]),
      ],
      5,
    ).map((c) => c.escala.iata);
    expect(orden).toEqual(['ALT', 'MED', 'SIN']);
  });

  it('a igual OTP prefiere la conexión más corta y respeta el límite', () => {
    const orden = rankearEscalas(
      [
        candidata('LEJ', [90, 90], [900, 900]),
        candidata('CER', [90, 90], [300, 300]),
        candidata('OTR', [50, 50]),
      ],
      2,
    ).map((c) => c.escala.iata);
    expect(orden).toEqual(['CER', 'LEJ']);
  });

  it('un tramo sin métrica deja el combinado en null', () => {
    const c = candidata('MIX', [90, 90]);
    const [conexion] = rankearEscalas([{ ...c, segundoTramo: null }], 5);
    expect(conexion.otp15Combinado).toBeNull();
    expect(conexion.tramos[1]).toEqual({ otp15: null, nivel: 'SIN_DATOS' });
  });
});
