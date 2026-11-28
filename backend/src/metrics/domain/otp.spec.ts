import { clasificarOtp, resumirPuntualidad } from './otp.js';

describe('OTP FlyWise v1', () => {
  it('pondera los resultados elegibles y separa la evidencia insuficiente', () => {
    expect(
      resumirPuntualidad([
        { estado: 'ARRIVED', demoraLlegadaMinutos: 15 },
        { estado: 'ARRIVED', demoraLlegadaMinutos: 15 + 1 / 60 },
        { estado: 'ARRIVED', demoraLlegadaMinutos: null },
        { estado: 'UNKNOWN', demoraLlegadaMinutos: null },
        { estado: 'DIVERTED', demoraLlegadaMinutos: null },
        { estado: 'CANCELLED', demoraLlegadaMinutos: null },
      ]),
    ).toEqual({
      total: 6,
      elegibles: 3,
      puntuales: 1,
      cancelados: 1,
      desviados: 1,
      sinEvidencia: 2,
      sinEstado: 1,
      demoraTotal: 31n,
    });
  });
});

describe('clasificarOtp', () => {
  it.each([
    [100, 10, 'ALTA'],
    [85.01, 10, 'ALTA'],
    [85, 10, 'MEDIA'],
    [60, 10, 'MEDIA'],
    [59.99, 10, 'BAJA'],
    [0, 10, 'BAJA'],
  ] as const)('clasifica %s %% como %s', (otp15, observados, nivel) => {
    expect(clasificarOtp(otp15, observados)).toBe(nivel);
  });

  it('distingue operaciones sin muestra elegible de la ausencia de datos', () => {
    expect(clasificarOtp(null, 3)).toBe('SIN_OTP');
    expect(clasificarOtp(null, 0)).toBe('SIN_DATOS');
  });
});
