import { InterceptorTiempoRespuesta } from './performance.interceptor.js';
import { ExecutionContext, CallHandler, Logger, Sse } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';

describe('InterceptorTiempoRespuesta', () => {
  let interceptor: InterceptorTiempoRespuesta;
  const registrar = jest.fn();

  beforeEach(() => {
    registrar.mockReset();
    interceptor = new InterceptorTiempoRespuesta({ registrar });
  });

  it('does not set headers after a controller has sent the response', (done) => {
    const setHeader = jest.fn(() => {
      throw new Error('Headers already sent');
    });
    const context = {
      getHandler: () => () => undefined,
      switchToHttp: () => ({
        getResponse: () => ({ headersSent: true, setHeader }),
        getRequest: () => ({ method: 'GET', url: '/api/salud' }),
      }),
    } as unknown as ExecutionContext;
    interceptor
      .intercept(context, { handle: () => of({ estado: 'ok' }) })
      .subscribe({
        error: done,
        complete: () => {
          expect(setHeader).not.toHaveBeenCalled();
          done();
        },
      });
  });

  it('should intercept request and set X-Response-Time header', (done) => {
    const mockSetHeader = jest.fn();
    const mockContext = {
      getHandler: () => () => undefined,
      switchToHttp: () => ({
        getResponse: () => ({ setHeader: mockSetHeader }),
        getRequest: () => ({ method: 'GET', url: '/api/rutas/explorar' }),
      }),
    } as unknown as ExecutionContext;

    const mockCallHandler: CallHandler = {
      handle: () => of({ success: true }),
    };

    interceptor.intercept(mockContext, mockCallHandler).subscribe({
      next: (val) => {
        expect(val).toEqual({ success: true });
        expect(mockSetHeader).toHaveBeenCalledWith(
          'X-Response-Time',
          expect.stringMatching(/^\d+ms$/),
        );
      },
      complete: () => {
        done();
      },
    });
  });

  class Controlador {
    @Sse('stream')
    flujo() {
      return of();
    }
    normal() {}
  }

  const contextoCon = (
    request: object,
    handler: keyof Controlador = 'normal',
  ) =>
    ({
      getHandler: () => Controlador.prototype[handler],
      switchToHttp: () => ({
        getResponse: () => ({ setHeader: jest.fn() }),
        getRequest: () => ({
          method: 'GET',
          url: '/api/x',
          headers: {},
          ...request,
        }),
      }),
    }) as unknown as ExecutionContext;

  it('registra la latencia con la ruta plantilla y no con la URL con ids', async () => {
    const contexto = contextoCon({
      url: '/api/rutas/123?pagina=2',
      route: { path: '/api/rutas/:id' },
    });
    await lastValueFrom(
      interceptor.intercept(contexto, { handle: () => of(1) }),
    );
    expect(registrar).toHaveBeenCalledTimes(1);
    expect(registrar).toHaveBeenCalledWith(
      'GET /api/rutas/:id',
      expect.any(Number),
    );
  });

  it('registra una sola muestra aunque el handler emita varias veces', async () => {
    const contexto = contextoCon({ route: { path: '/api/x' } });
    await lastValueFrom(
      interceptor.intercept(contexto, { handle: () => of(1, 2, 3) }),
    );
    expect(registrar).toHaveBeenCalledTimes(1);
  });

  it('no registra rutas sin plantilla ni flujos SSE', async () => {
    await lastValueFrom(
      interceptor.intercept(contextoCon({}), { handle: () => of(1) }),
    );
    await lastValueFrom(
      interceptor.intercept(
        contextoCon({ route: { path: '/api/etl/monitoreo/stream' } }, 'flujo'),
        { handle: () => of(1) },
      ),
    );
    expect(registrar).not.toHaveBeenCalled();
  });

  it('no mide ni advierte la duración de un flujo SSE en cada evento', async () => {
    const advertencia = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const ahora = jest.spyOn(performance, 'now');
    ahora.mockReturnValueOnce(0).mockReturnValue(5000);
    await lastValueFrom(
      interceptor.intercept(
        // Como llega a través del proxy de Nuxt: sin `Accept: text/event-stream`.
        contextoCon({}, 'flujo'),
        { handle: () => of(1, 2, 3) },
      ),
    );
    expect(advertencia).not.toHaveBeenCalled();
    ahora.mockRestore();
    advertencia.mockRestore();
  });
});
