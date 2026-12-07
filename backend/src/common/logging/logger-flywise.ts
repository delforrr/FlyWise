import { ConsoleLogger, type LogLevel } from '@nestjs/common';
import { correlacionActual } from './correlacion.js';
import { etiquetaDe } from './etiquetas.js';
import { aTexto, marcosDe } from './sanitizar.js';

const NIVELES: Record<string, LogLevel[]> = {
  error: ['fatal', 'error'],
  warn: ['fatal', 'error', 'warn'],
  info: ['fatal', 'error', 'warn', 'log'],
  debug: ['fatal', 'error', 'warn', 'log', 'debug'],
};

export function nivelesDe(nivel?: string, entorno?: string): LogLevel[] {
  return (
    NIVELES[nivel ?? ''] ?? NIVELES[entorno === 'production' ? 'info' : 'debug']
  );
}

/** Antepone la etiqueta (si el mensaje no trae una) y añade la correlación. */
function linea(mensaje: unknown, contexto?: string) {
  const texto = aTexto(mensaje);
  const etiquetado = /^\[[A-Z][A-Z ]*\]/.test(texto)
    ? texto
    : `[${etiquetaDe(contexto) ?? 'SISTEMA'}] ${texto}`;
  const id = correlacionActual();
  return id ? `${etiquetado} (${id})` : etiquetado;
}

/** Salida de Nest con sanitización, etiquetas y el nivel `log` mostrado como INFO. */
export class LoggerFlyWise extends ConsoleLogger {
  constructor(niveles: LogLevel[]) {
    super({ logLevels: niveles });
  }

  override log(mensaje: unknown, contexto?: string) {
    super.log(linea(mensaje, contexto), contexto);
  }

  override debug(mensaje: unknown, contexto?: string) {
    super.debug(linea(mensaje, contexto), contexto);
  }

  override verbose(mensaje: unknown, contexto?: string) {
    super.verbose(linea(mensaje, contexto), contexto);
  }

  override warn(mensaje: unknown, contexto?: string) {
    super.warn(linea(mensaje, contexto), contexto);
  }

  override fatal(mensaje: unknown, contexto?: string) {
    super.fatal(linea(mensaje, contexto), contexto);
  }

  /** El detalle puede ser una traza, un texto o el error mismo. */
  override error(mensaje: unknown, detalle?: unknown, contexto?: string) {
    const error = mensaje instanceof Error ? mensaje : detalle;
    const traza =
      error instanceof Error ? error.stack : (detalle as string | undefined);
    const marcos = typeof traza === 'string' ? marcosDe(traza) : undefined;
    const causa =
      detalle !== undefined && !(typeof detalle === 'string' && marcos)
        ? `: ${aTexto(detalle)}`
        : '';
    super.error(
      linea(`${aTexto(mensaje)}${causa}`, contexto),
      marcos,
      contexto,
    );
  }

  protected override formatMessage(
    ...partes: Parameters<ConsoleLogger['formatMessage']>
  ) {
    return super.formatMessage(...partes).replace(/\bLOG\b/, 'INFO');
  }
}
