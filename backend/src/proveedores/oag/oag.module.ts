import { ConsultasOagRepository } from './infraestructura/consultas-oag.repository.js';
import { ConsultasOag } from './consultas-oag.service.js';
import { ResolverAlcanceOag } from './resolver-alcance-oag.js';
import { ADAPTADOR_OAG, AdaptadorOag } from './adaptador/adaptador-oag.js';
import { soloWorker } from '../../config/rol.js';
import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import type { AdaptadorOperaciones } from '../../ingesta/aplicacion/adaptador-operaciones.js';
import type {
  CursorOag,
  LecturaOag,
  OperacionOag,
} from './aplicacion/alcance-oag.js';
import { CargarOag } from './aplicacion/cargar-oag.js';
import { OagController } from './oag.controller.js';
import { PlanMensualOagController } from './plan-mensual-oag.controller.js';
import { OagService } from './oag.service.js';
import { ColaOag } from './cola-oag.service.js';
import { ListadoOag } from './listado-oag.service.js';
import { ProcesarOag } from './procesar-oag.service.js';
import { RecuperacionOag } from './recuperacion-oag.service.js';
import { SolicitudesOag } from './solicitudes-oag.service.js';
import { EjecutoresModule } from '../../ingesta/procesos/ejecutores.module.js';
import { EjecutorOag } from './ejecutor-oag.js';
import { EjecucionesModule } from '../../ingesta/ejecuciones/ejecuciones.module.js';
import { COLA_OAG } from './cola-oag.js';
import { OagProcessor } from './oag.processor.js';
import { CatalogoOagRepository } from './infraestructura/catalogo-oag.repository.js';
import { PublicacionOagRepository } from './infraestructura/publicacion-oag.repository.js';
import { ServiciosOagRepository } from './infraestructura/servicios-oag.repository.js';
import { SolicitudesOagRepository } from './infraestructura/solicitudes-oag.repository.js';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../../infraestructura/redis/redis.service.js';
import { EstadoOagService } from './estado-oag.service.js';
import { cuotaOag } from './cuota-oag.js';
import { presupuestoOag } from './presupuesto-oag.js';
import { ReanudacionOagService } from './reanudacion-oag.service.js';
import { CampaniaOag } from './campania-oag.service.js';
import { CampaniaOagRepository } from './infraestructura/campania-oag.repository.js';
import { PopularidadRutasRepository } from '../../catalogo/rutas/popularidad-rutas.repository.js';
import {
  RutasSinDatos,
  RutasSinDatosModule,
} from '../../catalogo/rutas/rutas-sin-datos.js';
import {
  ConsumoOagService,
  intervaloMinimoOag,
  planOag,
} from './consumo-oag.service.js';
import {
  LecturaProgresoOag,
  SeguimientoOagService,
} from './seguimiento-oag.service.js';
import {
  OAG_CLAVE_ENTORNO,
  OAG_LIMITE_PREVIO,
} from './adaptador/flight-info.js';

export const proveedoresOag = [
  {
    provide: ADAPTADOR_OAG,
    inject: [ConfigService, RedisService],
    useFactory: (config: ConfigService, redis: RedisService) =>
      new AdaptadorOag(
        () => config.get<string>(OAG_CLAVE_ENTORNO),
        Number(config.get('OAG_PAGE_SIZE', OAG_LIMITE_PREVIO)),
        (clave) => ({
          cuota: cuotaOag(redis.getClient(), clave, intervaloMinimoOag(config)),
          presupuesto: presupuestoOag(
            redis.getClient(),
            clave,
            planOag(config),
          ),
        }),
      ),
  },
  PublicacionOagRepository,
  ServiciosOagRepository,
  SolicitudesOagRepository,
  CatalogoOagRepository,
  ResolverAlcanceOag,
  {
    provide: CargarOag,
    inject: [ADAPTADOR_OAG, PublicacionOagRepository],
    useFactory: (
      adaptador: AdaptadorOperaciones<LecturaOag, OperacionOag, CursorOag>,
      repositorio: PublicacionOagRepository,
    ) => new CargarOag(adaptador, repositorio),
  },
  ColaOag,
  ListadoOag,
  EstadoOagService,
  ConsumoOagService,
  CampaniaOag,
  CampaniaOagRepository,
  PopularidadRutasRepository,
  ReanudacionOagService,
  LecturaProgresoOag,
  SeguimientoOagService,
  ConsultasOag,
  ConsultasOagRepository,
  SolicitudesOag,
  RecuperacionOag,
  ProcesarOag,
  OagService,
];

@Module({
  imports: [
    EjecucionesModule,
    EjecutoresModule,
    RutasSinDatosModule,
    BullModule.registerQueue({ name: COLA_OAG }),
  ],
  exports: [OagService, ResolverAlcanceOag],
  controllers: [OagController, PlanMensualOagController],
  providers: [...proveedoresOag, EjecutorOag, ...soloWorker(OagProcessor)],
})
export class OagModule {
  constructor(sinDatos: RutasSinDatos, campania: CampaniaOag) {
    sinDatos.registrar(() => campania.rutasSinDatos());
  }
}
