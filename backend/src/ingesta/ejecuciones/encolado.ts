import { type Logger, ServiceUnavailableException } from '@nestjs/common';

/**
 * La ejecución ya está registrada y la recuperación periódica la volverá a
 * encolar: la solicitud se acepta igual.
 */
export async function encolarORecuperar(
  logger: Logger,
  descripcion: string,
  encolar: () => Promise<unknown>,
) {
  try {
    await encolar();
    logger.debug(`${descripcion}: encolado`);
  } catch (error) {
    logger.warn(`${descripcion}: encolado pendiente de recuperación`);
    logger.warn(error);
  }
}

/**
 * Sin recuperación periódica, una ejecución que no se encola queda fallida.
 * La cola no responde: es un 503, no un error de la solicitud.
 */
export async function encolarOFallar({
  logger,
  encolar,
  marcarFallida,
  mensaje,
}: {
  logger: Logger;
  encolar: () => Promise<unknown>;
  marcarFallida: (mensaje: string) => Promise<unknown>;
  mensaje: string;
}) {
  try {
    await encolar();
  } catch (error) {
    logger.error(mensaje, error instanceof Error ? error.stack : error);
    await marcarFallida(mensaje);
    throw new ServiceUnavailableException(mensaje);
  }
}
