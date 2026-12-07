#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/4af01a21c2594132f921f6a89ee7343b77ea81875631c535639b4230756ea4cc/contract';
import endContract from '../../snapshots/4af01a21c2594132f921f6a89ee7343b77ea81875631c535639b4230756ea4cc/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/e9c9f35855f8e4878730355a4bcad8eec727928e3f408cfb2904153180984ca2/contract';
import startContract from '../../snapshots/e9c9f35855f8e4878730355a4bcad8eec727928e3f408cfb2904153180984ca2/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'ejecuciones',
        column: col('filas_excluidas', 'int4', {
          notNull: true,
          default: lit(0),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'ejecuciones',
        constraint: 'ck_ejecuciones_excluidas_check_12fa13d8',
        expression: sql`((filas_excluidas >= 0) AND (filas_excluidas <= filas_descartadas))`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
