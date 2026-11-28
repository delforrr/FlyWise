import { BadRequestException } from '@nestjs/common';
import { createReadStream } from 'node:fs';
import { access, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';

/**
 * Archivos que un administrador sube para un servicio de tipo "archivo".
 * Se guardan con el nombre aleatorio que asigna multer y el worker los lee por stream (RNF-04).
 * El API y el worker deben compartir este directorio.
 */
export const DIRECTORIO_CARGAS =
  process.env.ETL_UPLOAD_DIR ?? join(tmpdir(), 'flywise-cargas');

const MB = 1024 * 1024;
export const TAMANO_MAXIMO_CARGA =
  Number(process.env.ETL_UPLOAD_MAX_MB ?? 512) * MB;

export const EXTENSIONES_CARGA = ['.csv', '.dat', '.txt', '.tsv'];

/** Archivo recibido por multer con `dest`; solo se usan estos campos. */
export interface ArchivoSubido {
  filename: string;
  originalname: string;
  size: number;
}

// multer con `dest` nombra los archivos con 16 bytes aleatorios en hexadecimal.
const ID_CARGA = /^[a-f0-9]{32}$/;

function rutaCarga(archivoId: string) {
  if (!ID_CARGA.test(archivoId))
    throw new BadRequestException('Identificador de archivo inválido');
  return join(DIRECTORIO_CARGAS, archivoId);
}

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

/** Abre la carga por stream; falla con un mensaje legible si el archivo ya no existe. */
export async function leerCarga(archivoId: string) {
  const ruta = rutaCarga(archivoId);
  try {
    await access(ruta);
  } catch {
    throw new Error(CARGA_NO_DISPONIBLE);
  }
  return createReadStream(ruta);
}

/** Borra una carga; si ya no existe no es un error. */
export function borrarCarga(archivoId: string) {
  return rm(rutaCarga(archivoId), { force: true });
}
