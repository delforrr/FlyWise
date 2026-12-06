import { ConfigService } from '@nestjs/config';
import { proveedoresEjecuciones } from '../../src/ingesta/ejecuciones/ejecuciones.module.js';
import { RegistroEjecutores } from '../../src/ingesta/procesos/registro-ejecutores.js';
import { CargasArchivo } from '../../src/ingesta/procesos/cargas-archivo.js';
import {
  crearPoliticaFuentes,
  PoliticaFuentes,
} from '../../src/proveedores/comun/adaptador/politica-fuentes.js';

export const politicaFuentes = crearPoliticaFuentes(
  (nombre) => process.env[nombre],
);
export const cargasArchivo = new CargasArchivo(new ConfigService());

export const proveedoresEtl = [
  ...proveedoresEjecuciones,
  RegistroEjecutores,
  { provide: PoliticaFuentes, useValue: politicaFuentes },
  { provide: CargasArchivo, useValue: cargasArchivo },
];
