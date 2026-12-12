import { SERVICIO_ANAC_BRASIL_ID } from '../../ingesta/servicios/servicios.constants.js';
import { PROVEEDOR_ANAC_BRASIL } from './anac-brasil.constants.js';

/**
 * Servicio de sistema de ANAC Brasil: puntualidad de los vuelos regulares que operan en
 * Brasil (VRA). ANAC publica cada mes hacia fines del siguiente: el disparo del día 5 toma
 * el último mes ya publicado. Lo que el administrador cambia después vive en la base.
 */
export const SERVICIO_ANAC_BRASIL = {
  id: SERVICIO_ANAC_BRASIL_ID,
  nombre: 'ANAC Brasil: Voo Regular Ativo',
  slug: 'anac-brasil',
  proveedor: PROVEEDOR_ANAC_BRASIL,
  entidadDestino: 'otp_metrics' as const,
  descripcion:
    'Carga mensual del VRA de ANAC Brasil: vuelos regulares desde, hacia y dentro de Brasil.',
  esSistema: true,
  pausado: false,
  expresionCron: '0 3 5 * *',
  zonaHoraria: 'America/Argentina/Buenos_Aires',
  configuracion: { conexion: {}, mapeoEsquema: [] },
};
