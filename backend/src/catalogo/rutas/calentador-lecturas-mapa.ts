import { Injectable, Optional, type OnModuleInit } from '@nestjs/common';
import {
  RegistroCalentadores,
  type LecturaCalentable,
} from '../../infraestructura/cache/calentamiento-cache.js';
import { LecturaMapaService } from '../../operaciones/otp/lectura-mapa.service.js';
import { OtpService } from '../../operaciones/otp/otp.service.js';
import { RutasGlobalesDto } from './dto/rutas-globales.dto.js';

/** Los valores de `limit` que acepta el DTO: cada uno es una clave de caché distinta. */
const LIMITES_GLOBALES = [10, 20, 50, 100] as const;

/**
 * Lecturas públicas que se precalculan tras cada invalidación. Para sumar una, agregar
 * un elemento a `lecturas()`: debe pasar por el mismo método cacheado que usa el controlador.
 */
@Injectable()
export class CalentadorLecturasMapa implements OnModuleInit {
  constructor(
    private readonly mapa: LecturaMapaService,
    private readonly metricas: OtpService,
    // Opcional como la caché: sin CacheModule (pruebas que arman RutasModule) no hay a quién registrar.
    // Con `?` y no con `| undefined`: la unión borra el tipo del metadato y Nest no inyecta nada.
    @Optional() private readonly registro?: RegistroCalentadores,
  ) {}

  onModuleInit() {
    this.registro?.registrar(...this.lecturas());
  }

  lecturas(): LecturaCalentable[] {
    return [
      ...LIMITES_GLOBALES.map((limit) => ({
        nombre: `rutas-globales-top-${limit}`,
        calentar: async () => {
          // Vista global sin filtros: la única variante que cachea LecturaMapaService.globales.
          const dto = Object.assign(new RutasGlobalesDto(), {
            mode: 'global' as const,
            limit,
          });
          return { filas: (await this.mapa.globales(dto)).rutas.length };
        },
      })),
      {
        nombre: 'mapa-opciones',
        calentar: async () => {
          const { periodos, aerolineas } = await this.metricas.opcionesMapa();
          return { filas: periodos.length + aerolineas.length };
        },
      },
      {
        // La portada lo pide en cada visita: es la primera lectura tras publicar.
        nombre: 'metricas-resumen',
        calentar: async () => {
          const { rutasConMetrica } = await this.metricas.resumen();
          return { filas: rutasConMetrica };
        },
      },
    ];
  }
}
