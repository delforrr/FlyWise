#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/5fa2bd3b0c29f9f63849c41c2afd2fa4ba8710fe8bbe5921a3167f057b705c70/contract';
import startContract from '../../snapshots/5fa2bd3b0c29f9f63849c41c2afd2fa4ba8710fe8bbe5921a3167f057b705c70/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/acc4a082e4b76d0327748974edce5f63f6a862ab16953f95d81779ebf3cced69/contract';
import endContract from '../../snapshots/acc4a082e4b76d0327748974edce5f63f6a862ab16953f95d81779ebf3cced69/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropCheckConstraint({
        schema: 'public',
        table: 'identidades_aerolinea',
        constraint: 'identidades_aerolinea_proveedor_check_e2567dc0',
      }),
      this.dropCheckConstraint({
        schema: 'public',
        table: 'identidades_aeropuerto',
        constraint: 'identidades_aeropuerto_proveedor_check_e2567dc0',
      }),
      this.dropCheckConstraint({
        schema: 'public',
        table: 'servicios',
        constraint: 'servicios_proveedor_check_e2567dc0',
      }),
      this.createTable({
        schema: 'public',
        table: 'preparacion_anac_brasil',
        columns: [
          col('ejecucion_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('identidad', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('numero_fila', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('observacion', 'jsonb', { notNull: true, codecRef: { codecId: 'pg/jsonb@1' } }),
        ],
        constraints: [primaryKey(['ejecucion_id', 'identidad'])],
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'identidades_aerolinea',
        constraint: 'identidades_aerolinea_proveedor_check_37133901',
        expression: sql`"proveedor" IN ('OpenFlights', 'OurAirports', 'OAG', 'BTS', 'ANAC', 'EUROCONTROL', 'ANAC_BRASIL', 'Personalizado')`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'identidades_aeropuerto',
        constraint: 'identidades_aeropuerto_proveedor_check_37133901',
        expression: sql`"proveedor" IN ('OpenFlights', 'OurAirports', 'OAG', 'BTS', 'ANAC', 'EUROCONTROL', 'ANAC_BRASIL', 'Personalizado')`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'servicios',
        constraint: 'servicios_proveedor_check_37133901',
        expression: sql`"proveedor" IN ('OpenFlights', 'OurAirports', 'OAG', 'BTS', 'ANAC', 'EUROCONTROL', 'ANAC_BRASIL', 'Personalizado')`,
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'preparacion_anac_brasil',
        foreignKey: {
          name: 'preparacion_anac_brasil_ejecucion_id_fkey',
          columns: ['ejecucion_id'],
          references: { schema: 'public', table: 'ejecuciones', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
