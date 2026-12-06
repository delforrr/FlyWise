import { ThrottlerModule } from '@nestjs/throttler';

/** Intentos permitidos por IP y ruta en iniciar-sesion y renovar dentro de cada ventana. */
export const LIMITE_INTENTOS = 10;

/**
 * Frena la fuerza bruta sobre las credenciales y el refresco. En memoria: hay una sola
 * instancia de la API; con varias habría que llevar el almacenamiento a Redis.
 */
export const limiteAutenticacion = () =>
  ThrottlerModule.forRoot([
    { name: 'autenticacion', ttl: 60_000, limit: LIMITE_INTENTOS },
  ]);
