import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createReadStream } from 'node:fs';
import { access, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';

/**
 * Archivos que un administrador sube para un servicio de tipo "archivo".
 * Se guardan con el nombre aleatorio que asigna multer y el worker los lee por stream (RNF-04).
 * El API y el worker deben compartir este directorio.
 */
const MB = 1024 * 1024;

/** Dónde se guardan las cargas y cuánto pueden pesar. */
export function configuracionCargas(config: ConfigService) {
  return {
    directorio:
      config.get<string>('ETL_UPLOAD_DIR') ?? join(tmpdir(), 'flywise-cargas'),
    tamanoMaximo: Number(config.get('ETL_UPLOAD_MAX_MB') ?? 512) * MB,
  };
}

/** Opciones de multer para recibir la carga en disco. */
export function opcionesMulter(config: ConfigService) {
  const { directorio, tamanoMaximo } = configuracionCargas(config);
  return { dest: directorio, limits: { fileSize: tamanoMaximo, files: 1 } };
}

const EXTENSIONES_CARGA = ['.csv', '.dat', '.txt', '.tsv'];

/** Archivo recibido por multer con `dest`; solo se usan estos campos. */
export interface ArchivoSubido {
  filename: string;
  originalname: string;
}

// multer con `dest` nombra los archivos con 16 bytes aleatorios en hexadecimal.
const ID_CARGA = /^[a-f0-9]{32}$/;

export function filtrarExtension(
  _req: unknown,
  archivo: { originalname: string },
  aceptar: (error: Error | null, aceptado: boolean) => void,
) {
  const extension = extname(archivo.originalname).toLowerCase();
  if (EXTENSIONES_CARGA.includes(extension)) return aceptar(null, true);
  aceptar(
    new BadRequestException(
      `Formato no admitido. Usá ${EXTENSIONES_CARGA.join(', ')}.`,
    ),
    false,
  );
}

export const CARGA_NO_DISPONIBLE =
  'El archivo de esta carga ya no está disponible. Subilo de nuevo desde Servicios.';

@Injectable()
export class CargasArchivo {
  private readonly logger = new Logger(CargasArchivo.name);
  readonly directorio: string;

  constructor(config: ConfigService) {
    this.directorio = configuracionCargas(config).directorio;
  }

  /** Abre la carga por stream; falla con un mensaje legible si el archivo ya no existe. */
  async leer(archivoId: string) {
    const ruta = this.ruta(archivoId);
    try {
      await access(ruta);
    } catch (error) {
      // El mensaje al usuario es genérico: la causa (permisos, disco) queda en el log.
      this.logger.warn(`No se pudo abrir la carga ${archivoId}`);
      this.logger.warn(error);
      throw new Error(CARGA_NO_DISPONIBLE);
    }
    return createReadStream(ruta);
  }

  /** Borra una carga; si ya no existe no es un error. */
  borrar(archivoId: string) {
    return rm(this.ruta(archivoId), { force: true });
  }

  private ruta(archivoId: string) {
    if (!ID_CARGA.test(archivoId))
      throw new BadRequestException('Identificador de archivo inválido');
    return join(this.directorio, archivoId);
  }
}
