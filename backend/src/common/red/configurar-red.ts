import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';

/**
 * Node da 250 ms a cada dirección al conectar. Sin ruta IPv6, una conexión IPv4
 * más lenta (api.oag.com ronda los 360 ms a veces) fallaba con ETIMEDOUT.
 */
export function configurarRed() {
  setDefaultAutoSelectFamilyAttemptTimeout(2000);
}
