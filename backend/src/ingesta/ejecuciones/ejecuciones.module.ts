import { Module, type Provider } from '@nestjs/common';
import { CicloEjecucion } from '../aplicacion/ciclo-ejecucion.js';
import { EjecucionesRepository } from './ejecuciones.repository.js';
import { HistorialEjecucionesRepository } from './historial-ejecuciones.repository.js';
import { RecuperacionEjecuciones } from './recuperacion.js';

export const proveedoresEjecuciones: Provider[] = [
  EjecucionesRepository,
  HistorialEjecucionesRepository,
  RecuperacionEjecuciones,
  {
    provide: CicloEjecucion,
    inject: [EjecucionesRepository],
    useFactory: (registro: EjecucionesRepository) =>
      new CicloEjecucion(registro),
  },
];

@Module({
  providers: proveedoresEjecuciones,
  exports: [
    EjecucionesRepository,
    HistorialEjecucionesRepository,
    RecuperacionEjecuciones,
    CicloEjecucion,
  ],
})
export class EjecucionesModule {}
