import { AsyncLocalStorage } from 'node:async_hooks';

/** Identificador de la petición o del trabajo en curso, para seguir sus líneas. */
const almacen = new AsyncLocalStorage<string>();

export const conCorrelacion = <T>(id: string, accion: () => T): T =>
  almacen.run(id, accion);

export const correlacionActual = () => almacen.getStore();
