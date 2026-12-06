import { Module } from '@nestjs/common';
import { EjecucionesModule } from '../../ingesta/ejecuciones/ejecuciones.module.js';
import { EjecutoresModule } from '../../ingesta/procesos/ejecutores.module.js';
import { ProcesosModule } from '../../ingesta/procesos/procesos.module.js';
import { EjecucionCatalogoService } from './ejecucion-catalogo.service.js';
import { IdentidadesController } from './identidades.controller.js';
import { ImportadorCatalogo } from './importador-catalogo.service.js';
import { IdentidadesOurAirportsRepository } from './infraestructura/identidades-ourairports.repository.js';
import { ImportacionCatalogoRepository } from './infraestructura/importacion-catalogo.repository.js';
import { ImportacionCatalogoService } from './importacion-catalogo.service.js';

/** Importa OurAirports y OpenFlights y se registra como ejecutor de catálogo. */
@Module({
  imports: [EjecucionesModule, EjecutoresModule, ProcesosModule],
  controllers: [IdentidadesController],
  providers: [
    ImportacionCatalogoRepository,
    IdentidadesOurAirportsRepository,
    ImportacionCatalogoService,
    ImportadorCatalogo,
    EjecucionCatalogoService,
  ],
})
export class CatalogosModule {}
