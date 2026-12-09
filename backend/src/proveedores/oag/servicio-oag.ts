import { PROCESO_OAG_ID } from '../../ingesta/servicios/servicios.constants.js';
import { PROGRAMACION_OAG } from './aplicacion/campania-oag.js';

/** Servicio de sistema de OAG: vuelos y OTP por tramo. Lo que el administrador cambia después vive en la base. */
export const SERVICIO_OAG = {
  id: PROCESO_OAG_ID,
  nombre: 'OAG Flight Info v2',
  slug: 'oag',
  proveedor: 'OAG' as const,
  entidadDestino: 'otp_metrics' as const,
  descripcion: 'Operaciones de vuelos y OTP por tramo.',
  esSistema: true,
  pausado: true,
  // Se programa al reanudarlo: sin credencial el servicio queda pausado.
  ...PROGRAMACION_OAG,
  configuracion: {
    conexion: { periodo: '', tramos: [] },
    mapeoEsquema: [],
  },
};
