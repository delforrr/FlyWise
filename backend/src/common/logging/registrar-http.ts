import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { conCorrelacion } from './correlacion.js';
import { etiquetaDeRuta } from './etiquetas.js';

const logger = new Logger('HTTP');
const UUID = /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi;

/** Ruta plantilla, nunca la URL: la query puede llevar datos de entrada. */
export function plantillaDe(request: Request) {
  const plantilla = (request.route as { path?: unknown } | undefined)?.path;
  return typeof plantilla === 'string' && !plantilla.includes('{*')
    ? plantilla
    : '(sin ruta)';
}

/** Las lecturas y los errores esperables no ensucian INFO; los 5xx los detalla el filtro. */
function nivelDe(metodo: string, estado: number) {
  if ([401, 403, 429].includes(estado)) return 'warn';
  if (estado >= 400) return 'debug';
  return ['GET', 'HEAD', 'OPTIONS'].includes(metodo) ? 'debug' : 'log';
}

function resumen(request: Request, estado: number, duracionMs: number) {
  const ruta = request.originalUrl.split('?')[0];
  const { id } = (request as Request & { user?: { id?: string } }).user ?? {};
  const recursos = ruta.match(UUID);
  return [
    `[${etiquetaDeRuta(ruta)}] ${request.method} ${plantillaDe(request)} -> ${estado} en ${duracionMs} ms`,
    recursos && `recurso=${recursos.join(',')}`,
    id && `usuario=${id}`,
  ]
    .filter(Boolean)
    .join(' ');
}

/** Una línea por petición, incluidas las que los guards rechazan. */
export function registrarHttp(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  const inicio = performance.now();
  const correlacion = `req ${randomUUID().slice(0, 8)}`;
  response.once('close', () => {
    const duracion = Math.round(performance.now() - inicio);
    conCorrelacion(correlacion, () =>
      logger[nivelDe(request.method, response.statusCode)](
        resumen(request, response.statusCode, duracion),
      ),
    );
  });
  conCorrelacion(correlacion, next);
}
