import {
  clasificarOtp,
  demoraPromedioMin,
  resumirPuntualidad,
  tasaCancelacion,
  otpDeAerolinea,
} from './otp.js';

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

describe('tasaCancelacion', () => {
  it('divide los cancelados entre los vuelos con estado conocido', () => {
    expect(tasaCancelacion(100, 10, 0)).toBe(10);
    // 20 sin estado no se cuentan como operados: 10 / (100 - 20).
    expect(tasaCancelacion(100, 10, 20)).toBe(12.5);
  });

  it('distingue cero cancelaciones de la ausencia de base', () => {
    expect(tasaCancelacion(50, 0, 0)).toBe(0);
    expect(tasaCancelacion(0, 0, 0)).toBeNull();
    expect(tasaCancelacion(5, 0, 5)).toBeNull();
  });
});

describe('demoraPromedioMin', () => {
  it('promedia sobre los elegibles que no se desviaron', () => {
    expect(demoraPromedioMin(300, 12, 2)).toBe(30);
  });

  it('admite adelantos (promedio negativo) y devuelve null sin base', () => {
    expect(demoraPromedioMin(-20, 4, 0)).toBe(-5);
    expect(demoraPromedioMin(0, 3, 3)).toBeNull();
    expect(demoraPromedioMin(0, 0, 0)).toBeNull();
  });
});

describe('otpDeAerolinea', () => {
  it('no publica el porcentaje de una muestra de OAG con menos de 5 vuelos', () => {
    expect(otpDeAerolinea(4, 4, ['OAG'])).toBeNull();
    expect(otpDeAerolinea(4, 5, ['OAG'])).toBe(80);
    expect(otpDeAerolinea(1, 1, ['BTS'])).toBe(100);
  });
});
