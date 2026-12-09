#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/4af01a21c2594132f921f6a89ee7343b77ea81875631c535639b4230756ea4cc/contract';
import startContract from '../../snapshots/4af01a21c2594132f921f6a89ee7343b77ea81875631c535639b4230756ea4cc/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/6db074dbdf5711ae23108d7dd20b4afce0b2f46bb48a334b650aa478980595de/contract';
import endContract from '../../snapshots/6db074dbdf5711ae23108d7dd20b4afce0b2f46bb48a334b650aa478980595de/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'identidades_aerolinea',
        column: col('rechazado_en', 'timestamp(3)', {
          codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
        }),
      }),
      this.createIndex({
        schema: 'public',
        table: 'identidades_aerolinea',
        index: 'identidades_aerolinea_pendientes_idx',
        columns: ['proveedor', 'rechazado_en'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
