import { PROCESO_OAG_ID } from '../../ingesta/servicios/servicios.constants.js';

/** Servicio de sistema de OAG: vuelos y OTP por tramo. Lo que el administrador cambia después vive en la base. */
export const SERVICIO_OAG = {
  id: PROCESO_OAG_ID,
  nombre: 'OAG Flight Info v2',
  proveedor: 'OAG' as const,
  entidadDestino: 'otp_metrics' as const,
  descripcion: 'Operaciones de vuelos y OTP por tramo.',
  esSistema: true,
  pausado: true,
  configuracion: {
    conexion: { periodo: '', tramos: [] },
    mapeoEsquema: [],
  },
};
