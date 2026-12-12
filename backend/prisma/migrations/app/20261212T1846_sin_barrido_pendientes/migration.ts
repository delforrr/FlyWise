#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/3bd24c17ee6ad20fb3ca6dbae6671e3bd0f081ae49c6618300ae2d2c7e7e6de9/contract';
import endContract from '../../snapshots/3bd24c17ee6ad20fb3ca6dbae6671e3bd0f081ae49c6618300ae2d2c7e7e6de9/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/acc4a082e4b76d0327748974edce5f63f6a862ab16953f95d81779ebf3cced69/contract';
import startContract from '../../snapshots/acc4a082e4b76d0327748974edce5f63f6a862ab16953f95d81779ebf3cced69/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

/**
 * Retira el barrido OTP de métricas pendientes (docs/decisiones/0004-publicacion-otp.md):
 * borra `metricas_ruta.pendiente` y `metricas_ruta.error_actualizacion`, que ningún flujo
 * escribía (al migrar la base de desarrollo no había filas pendientes ni con error).
 * Vuelta atrás: `ALTER TABLE metricas_ruta ADD COLUMN pendiente boolean NOT NULL DEFAULT false,
 * ADD COLUMN error_actualizacion text`; los valores anteriores no se recuperan (todos eran
 * false / NULL). Una imagen anterior de la API vuelve a funcionar recién con esas columnas.
 */
export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropColumn({ schema: 'public', table: 'metricas_ruta', column: 'error_actualizacion' }),
      this.dropColumn({ schema: 'public', table: 'metricas_ruta', column: 'pendiente' }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
