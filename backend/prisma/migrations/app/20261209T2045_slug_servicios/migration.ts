#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/5fa2bd3b0c29f9f63849c41c2afd2fa4ba8710fe8bbe5921a3167f057b705c70/contract';
import endContract from '../../snapshots/5fa2bd3b0c29f9f63849c41c2afd2fa4ba8710fe8bbe5921a3167f057b705c70/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/6db074dbdf5711ae23108d7dd20b4afce0b2f46bb48a334b650aa478980595de/contract';
import startContract from '../../snapshots/6db074dbdf5711ae23108d7dd20b4afce0b2f46bb48a334b650aa478980595de/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, rawSql, sql } from '@prisma/orm-postgres/migration';

/**
 * Agrega `servicios.slug`, el identificador legible de las URL de la administración.
 * Los servicios del sistema reciben su slug fijo (el mismo que siembra el código); los demás,
 * uno derivado del nombre, con un sufijo del id si choca con otro o con una ruta reservada.
 * Vuelta atrás: `ALTER TABLE servicios DROP COLUMN slug` (no se pierde ningún otro dato).
 */
export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'servicios',
        column: col('slug', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      rawSql({
        id: 'data.servicios_slug',
        label: 'Completar el slug de los servicios existentes',
        operationClass: 'additive',
        target: { id: 'postgres' },
        precheck: [],
        execute: [
          {
            description: 'Slugs fijos de los servicios del sistema',
            sql: `UPDATE servicios SET slug = CASE id
              WHEN '00000000-0000-4000-8000-000000000003' THEN 'openflights-aerolineas'
              WHEN '00000000-0000-4000-8000-000000000004' THEN 'openflights-rutas'
              WHEN '00000000-0000-4000-8000-000000000010' THEN 'ourairports-paises'
              WHEN '00000000-0000-4000-8000-000000000011' THEN 'ourairports-aeropuertos'
              WHEN '00000000-0000-4000-8000-000000000020' THEN 'oag'
              WHEN '00000000-0000-4000-8000-000000000030' THEN 'anac'
              WHEN '00000000-0000-4000-8000-000000000040' THEN 'eurocontrol-network'
              WHEN '00000000-0000-4000-8000-000000000041' THEN 'eurocontrol-stakeholder'
              WHEN '00000000-0000-4000-8000-000000000050' THEN 'bts'
            END WHERE slug IS NULL`,
          },
          {
            description: 'Slug derivado del nombre para los demás servicios',
            sql: `WITH base AS (
                SELECT id, coalesce(nullif(btrim(regexp_replace(lower(translate(nombre,
                  'áàäâéèëêíìïîóòöôúùüûñçÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛÑÇ', 'aaaaeeeeiiiioooouuuuncaaaaeeeeiiiioooouuuunc')),
                  '[^a-z0-9]+', '-', 'g'), '-'), ''), 'fuente') AS slug
                FROM servicios WHERE slug IS NULL
              ), numerado AS (
                SELECT id, slug, row_number() OVER (PARTITION BY slug ORDER BY id) AS orden FROM base
              )
              UPDATE servicios s SET slug = CASE
                WHEN n.orden = 1
                  AND n.slug NOT IN ('anac', 'eurocontrol', 'bts', 'oag')
                  AND NOT EXISTS (SELECT 1 FROM servicios o WHERE o.slug = n.slug)
                THEN n.slug
                ELSE n.slug || '-' || left(replace(s.id, '-', ''), 8)
              END
              FROM numerado n WHERE s.id = n.id`,
          },
        ],
        postcheck: [],
      }),
      this.setNotNull({ schema: 'public', table: 'servicios', column: 'slug' }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'servicios',
        constraint: 'ck_servicios_slug_check_b8846fb6',
        expression: sql`(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text)`,
      }),
      this.addUnique({
        schema: 'public',
        table: 'servicios',
        constraint: 'servicios_slug_key',
        columns: ['slug'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
