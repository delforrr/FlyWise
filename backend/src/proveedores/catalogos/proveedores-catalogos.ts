import { IdentidadesOurAirportsRepository } from './infraestructura/identidades-ourairports.repository.js';
import { ImportacionCatalogoRepository } from './infraestructura/importacion-catalogo.repository.js';
import { ImportacionCatalogoService } from './importacion-catalogo.service.js';

/** Importación de catálogo con su repositorio: las pruebas e2e la arman sin el módulo completo. */
export const proveedoresImportacionCatalogo = [
  ImportacionCatalogoService,
  ImportacionCatalogoRepository,
];

/** Correspondencias de OurAirports, para los e2e que montan `IdentidadesController`. */
export const proveedoresIdentidadesCatalogo = [
  IdentidadesOurAirportsRepository,
];
