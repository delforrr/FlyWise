// Ids fijos de los servicios del sistema: las ejecuciones y publicaciones los referencian.

/** Servicio OAG del sistema (proceso de operaciones sembrado al iniciar). */
export const PROCESO_OAG_ID = '00000000-0000-4000-8000-000000000020';

// Servicios de un único registro por producto: se crean al configurarlos desde la administración.
export const SERVICIO_ANAC_ID = '00000000-0000-4000-8000-000000000030';
export const SERVICIOS_EUROCONTROL = {
  network: '00000000-0000-4000-8000-000000000040',
  stakeholder: '00000000-0000-4000-8000-000000000041',
} as const;

/** Servicio BTS por defecto: atribuye las cargas manuales y guarda la cobertura publicada. */
export const SERVICIO_BTS_ID = '00000000-0000-4000-8000-000000000050';

/** Servicio ANAC Brasil (VRA) por defecto: atribuye las cargas manuales y su cobertura publicada. */
export const SERVICIO_ANAC_BRASIL_ID = '00000000-0000-4000-8000-000000000060';
