import {
  Inject,
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { SSE_METADATA } from '@nestjs/common/constants.js';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Response, Request } from 'express';
import {
  REGISTRO_LATENCIAS,
  type RegistroLatencias,
} from '../metricas/registro-latencias.js';

/** Clave de agregación: método y ruta plantilla; sin plantilla (404) no hay muestra. */
export function claveDeLatencia(request: Request) {
  const plantilla = (request.route as { path?: unknown } | undefined)?.path;
  return typeof plantilla === 'string'
    ? `${request.method} ${plantilla}`
    : undefined;
}

/**
 * Los flujos SSE duran lo que el cliente quiera: su duración no es una latencia. Se reconocen
 * por el `@Sse` del handler y no por `Accept`, que el proxy de Nuxt no reenvía.
 */
const esFlujo = (context: ExecutionContext) =>
  Reflect.getMetadata(SSE_METADATA, context.getHandler()) === true;

@Injectable()
export class InterceptorTiempoRespuesta implements NestInterceptor {
  private readonly logger = new Logger(InterceptorTiempoRespuesta.name);

  constructor(
    @Inject(REGISTRO_LATENCIAS) private readonly latencias: RegistroLatencias,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const start = performance.now();
    const httpCtx = context.switchToHttp();
    const response = httpCtx.getResponse<Response>();
    const request = httpCtx.getRequest<Request>();
    // Cada evento del flujo pasaría por el tap: la "demora" sería el tiempo abierto y
    // se advertiría de latencia lenta en cada emisión.
    if (esFlujo(context)) return next.handle();
    let registrada = false;

    return next.handle().pipe(
      tap(() => {
        const duration = Math.round(performance.now() - start);
        if (
          response &&
          !response.headersSent &&
          typeof response.setHeader === 'function'
        ) {
          response.setHeader('X-Response-Time', `${duration}ms`);
        }

        const clave = claveDeLatencia(request);
        if (clave && !registrada) {
          registrada = true;
          this.latencias.registrar(clave, duration);
        }

        if (duration > 150) {
          this.logger.warn(
            `[RNF-01 Latencia > 150ms] ${request.method} ${request.url} tomó ${duration}ms`,
          );
        }
      }),
    );
  }
}
