import {
  ExceptionFilter,
  Catch,
  ConflictException,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { STATUS_CODES } from 'node:http';
import { Request, Response } from 'express';
import { plantillaDe } from '../logging/registrar-http.js';
import { describirError } from '../logging/sanitizar.js';

@Catch()
export class FiltroExcepcionesHttp implements ExceptionFilter {
  private readonly logger = new Logger(FiltroExcepcionesHttp.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const estado =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const { message, error, ejecucionId, errores } = cuerpoDeError(
      exception,
      estado,
    );

    if (estado >= 500) {
      this.logger.error(
        `${request.method} ${plantillaDe(request)} -> ${estado}: ${describirError(exception)}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    response.status(estado).json({
      statusCode: estado,
      timestamp: new Date().toISOString(),
      path: request.url,
      error,
      message,
      ...(ejecucionId && { ejecucionId }),
      ...(errores ? { errores } : {}),
    });
  }
}

interface CuerpoError {
  message: string | string[];
  error: string;
  ejecucionId?: string;
  errores?: unknown;
}

/** Traduce la excepción al cuerpo público; los detalles internos de un 500 no salen. */
function cuerpoDeError(exception: unknown, estado: number): CuerpoError {
  // Nest no siempre manda `error` (p. ej. el 401 de Passport): se deduce del estado.
  const nombreEstado = STATUS_CODES[estado] ?? 'Error';
  const cuerpo: CuerpoError = { message: nombreEstado, error: nombreEstado };
  if (!(exception instanceof HttpException)) return cuerpo;
  const respuesta = exception.getResponse();
  if (typeof respuesta === 'string') return { ...cuerpo, message: respuesta };
  if (typeof respuesta !== 'object' || respuesta === null) return cuerpo;
  const resObj = respuesta as Record<string, unknown>;
  return {
    message: (resObj.message as string | string[]) ?? cuerpo.message,
    error: (resObj.error as string) ?? cuerpo.error,
    ejecucionId: ejecucionDelConflicto(exception, resObj),
    errores: erroresDeValidacion(estado, resObj),
  };
}

/** Un 409 puede señalar la ejecución que ya estaba en curso. */
function ejecucionDelConflicto(
  exception: unknown,
  resObj: Record<string, unknown>,
) {
  return exception instanceof ConflictException &&
    typeof resObj.ejecucionId === 'string'
    ? resObj.ejecucionId
    : undefined;
}

/** Un 400 de validación detalla los errores por campo. */
function erroresDeValidacion(estado: number, resObj: Record<string, unknown>) {
  return estado === 400 && resObj.errores && typeof resObj.errores === 'object'
    ? resObj.errores
    : undefined;
}
