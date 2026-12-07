import type { PoliticaFuentes } from './politica-fuentes.js';
import { BadRequestException, Logger } from '@nestjs/common';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { get } from 'node:https';
import type { IncomingMessage } from 'node:http';
import {
  cabecerasDe,
  type ConexionHttp,
  type PipelineConnectionConfig,
} from '../../../ingesta/aplicacion/configuracion-proceso.js';

const logger = new Logger('FuenteHttp');

function analizarUrl(input: string) {
  try {
    return new URL(input);
  } catch {
    throw new BadRequestException('URL de catálogo inválida');
  }
}

function urlNoPermitida(url: URL, hostsPermitidos: readonly string[]) {
  const conCredenciales = Boolean(url.username || url.password);
  const conAdornos = Boolean(url.search || url.hash);
  const puertoAjeno = Boolean(url.port) && url.port !== '443';
  return (
    url.protocol !== 'https:' ||
    conCredenciales ||
    conAdornos ||
    puertoAjeno ||
    isIP(url.hostname) !== 0 ||
    !hostsPermitidos.includes(url.hostname)
  );
}

export function validateSourceUrl(
  input: string,
  { hostsPermitidos }: PoliticaFuentes,
): URL {
  const url = analizarUrl(input);
  if (urlNoPermitida(url, hostsPermitidos)) {
    throw new BadRequestException(
      'La fuente debe ser HTTPS, sin credenciales ni parámetros, y pertenecer a ETL_ALLOWED_HOSTS',
    );
  }
  return url;
}

export function sourceHeaders(
  conexion: PipelineConnectionConfig,
  politica: PoliticaFuentes,
): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const header of cabecerasDe(conexion)) {
    const value = politica.credencial(header.referenciaCredencial);
    if (
      !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(header.key) ||
      /^(host|connection|content-length|transfer-encoding|proxy-.*|cookie)$/i.test(
        header.key,
      ) ||
      !value
    ) {
      throw new BadRequestException(
        'Header o referencia de credencial no autorizados',
      );
    }
    if (/[\r\n]/.test(value))
      throw new BadRequestException('Credencial inválida');
    headers[header.key] = value;
  }
  return headers;
}

/** Rangos IPv4 que no son direcciones públicas: la fuente nunca puede resolver a ellos. */
const RANGOS_NO_PUBLICOS: ((a: number, b: number) => boolean)[] = [
  (a) => a === 0 || a === 10 || a === 127 || a >= 224,
  (a, b) => a === 100 && b >= 64 && b <= 127,
  (a, b) => a === 169 && b === 254,
  (a, b) => a === 172 && b >= 16 && b <= 31,
  (a, b) => a === 192 && (b === 0 || b === 168),
  (a, b) => a === 198 && (b === 18 || b === 19),
];

function publicAddress(address: string): boolean {
  if (isIP(address) !== 4) return false;
  const [a, b] = address.split('.').map(Number);
  return !RANGOS_NO_PUBLICOS.some((enRango) => enRango(a, b));
}

/** Resuelve el host una sola vez y exige que todas sus direcciones sean públicas. */
async function resolverDireccionPublica(url: URL, signal: AbortSignal) {
  let records: Awaited<ReturnType<typeof lookup>>[];
  try {
    records = await Promise.race([
      lookup(url.hostname, { all: true, family: 4 }),
      new Promise<never>((_, reject) =>
        signal.addEventListener('abort', () => reject(new Error('timeout')), {
          once: true,
        }),
      ),
    ]);
  } catch {
    throw new BadRequestException(
      'No fue posible resolver la fuente de catálogo',
    );
  }
  if (
    !records.length ||
    records.some(({ address }) => !publicAddress(address))
  ) {
    throw new BadRequestException(
      'La fuente de catálogo resuelve a una dirección no permitida',
    );
  }
  return records[0].address;
}

/** Acepta solo una respuesta 200 sin compresión HTTP; cualquier otra se descarta. */
function motivoDeRechazo(response: IncomingMessage) {
  if (response.statusCode !== 200)
    return `La fuente respondió HTTP ${response.statusCode ?? 'desconocido'}; no se siguen redirecciones`;
  const codificacion = response.headers['content-encoding'];
  if (codificacion && codificacion !== 'identity')
    return 'La fuente debe entregar CSV sin compresión HTTP';
  return null;
}

// Pin the validated IPv4 address so a second DNS lookup cannot bypass SSRF checks.
export async function openCsvSource(
  conexion: ConexionHttp,
  politica: PoliticaFuentes,
  tiempoLimiteSegundos = 300,
): Promise<IncomingMessage> {
  const url = validateSourceUrl(conexion.urlEndpoint, politica);
  const headers = sourceHeaders(conexion, politica);
  const signal = AbortSignal.timeout(tiempoLimiteSegundos * 1000);
  const direccion = await resolverDireccionPublica(url, signal);
  return new Promise<IncomingMessage>((resolve, reject) => {
    const request = get(
      url,
      {
        headers,
        family: 4,
        signal,
        lookup: (_hostname, _options, callback) => callback(null, direccion, 4),
      },
      (response) => {
        logger.debug(`GET ${url.hostname} -> ${response.statusCode}`);
        const motivo = motivoDeRechazo(response);
        if (!motivo) return resolve(response);
        response.destroy();
        reject(new BadRequestException(motivo));
      },
    );
    request.on('error', () =>
      reject(
        new BadRequestException(
          'No fue posible descargar la fuente de catálogo',
        ),
      ),
    );
  });
}

export function redactSourceRow(
  row: Record<string, string>,
  conexion: PipelineConnectionConfig,
  politica: PoliticaFuentes,
): Record<string, string> {
  const secrets = cabecerasDe(conexion)
    .map(({ referenciaCredencial }) =>
      politica.credencial(referenciaCredencial),
    )
    .filter((value): value is string => Boolean(value));
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key,
      /token|secret|password|authorization|api.?key|credential/i.test(key)
        ? '[REDACTED]'
        : secrets.reduce(
            (text, secret) => text.split(secret).join('[REDACTED]'),
            value,
          ),
    ]),
  );
}
