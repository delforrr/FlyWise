import { Subject } from 'rxjs';
import { MonitoreoController } from './monitoreo.controller.js';
import type { EventoMonitoreo, MonitoreoService } from './monitoreo.service.js';

const bearer = (exp?: number) =>
  `Bearer h.${Buffer.from(JSON.stringify({ sub: 'u', exp })).toString('base64url')}.f`;

describe('MonitoreoController', () => {
  beforeEach(() =>
    jest.useFakeTimers({ now: new Date('2026-12-06T12:00:00Z') }),
  );
  afterEach(() => jest.useRealTimers());

  function suscribir(autorizacion: string) {
    const fuente = new Subject<EventoMonitoreo>();
    const controller = new MonitoreoController({
      flujo: () => fuente.asObservable(),
    } as unknown as MonitoreoService);
    const recibidos: EventoMonitoreo[] = [];
    let completo = false;
    controller.stream(autorizacion).subscribe({
      next: (e) => recibidos.push(e),
      complete: () => (completo = true),
    });
    return { fuente, recibidos, estaCompleto: () => completo };
  }

  const evento: EventoMonitoreo = { type: 'error', data: { mensaje: 'x' } };

  it('cierra el flujo cuando vence el token y no emite más', () => {
    const exp = Date.parse('2026-12-06T12:00:30Z') / 1000;
    const { fuente, recibidos, estaCompleto } = suscribir(bearer(exp));
    fuente.next(evento);
    jest.advanceTimersByTime(29_999);
    expect(estaCompleto()).toBe(false);
    jest.advanceTimersByTime(1);
    expect(estaCompleto()).toBe(true);
    fuente.next(evento);
    expect(recibidos).toHaveLength(1);
  });

  it('sin exp legible corta a los 15 minutos', () => {
    const { estaCompleto } = suscribir(bearer());
    jest.advanceTimersByTime(15 * 60 * 1000 - 1);
    expect(estaCompleto()).toBe(false);
    jest.advanceTimersByTime(1);
    expect(estaCompleto()).toBe(true);
  });
});
