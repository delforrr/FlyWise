import { ExploracionRutas } from './exploracion-rutas.js';
import { ExploracionRutasRepository } from './exploracion-rutas.repository.js';
import { RutasAdminRepository } from './rutas-admin.repository.js';
import { RutasService } from './rutas.service.js';
import { PopularidadRutasRepository } from './popularidad-rutas.repository.js';

/** Piezas que componen RutasService; lo reutilizan el módulo y las pruebas e2e que lo arman a mano. */
export const proveedoresRutas = [
  RutasService,
  ExploracionRutas,
  ExploracionRutasRepository,
  RutasAdminRepository,
  PopularidadRutasRepository,
];
