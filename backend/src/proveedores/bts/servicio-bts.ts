import { SERVICIO_BTS_ID } from '../../ingesta/servicios/servicios.constants.js';

/**
 * Servicio de sistema de BTS: OTP de vuelos domésticos de Estados Unidos, que OAG no carga.
 * Corre el día 7 de cada mes, como OAG; el disparo toma el último mes que BTS ya publicó.
 * Lo que el administrador cambia después (pausa, cron, zona) vive en la base.
 */
export const SERVICIO_BTS = {
  id: SERVICIO_BTS_ID,
  nombre: 'BTS: On-Time Performance',
  slug: 'bts',
  proveedor: 'BTS' as const,
  entidadDestino: 'otp_metrics' as const,
  descripcion: 'Carga mensual de BTS para vuelos domésticos de Estados Unidos.',
  esSistema: true,
  pausado: false,
  expresionCron: '0 1 7 * *',
  zonaHoraria: 'America/Argentina/Buenos_Aires',
  configuracion: { conexion: {}, mapeoEsquema: [] },
};
