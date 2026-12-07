#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/e9c9f35855f8e4878730355a4bcad8eec727928e3f408cfb2904153180984ca2/contract';
import endContract from '../../snapshots/e9c9f35855f8e4878730355a4bcad8eec727928e3f408cfb2904153180984ca2/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
  rawSql,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      // El contrato usa geography(Point,4326).
      rawSql({
        id: 'extension.postgis',
        label: 'Activar PostGIS',
        operationClass: 'additive',
        target: { id: 'postgres' },
        precheck: [],
        execute: [
          { description: 'Activar PostGIS', sql: 'CREATE EXTENSION IF NOT EXISTS postgis' },
        ],
        postcheck: [],
      }),
      this.createTable({
        schema: 'public',
        table: 'aerolineas',
        columns: [
          col('activa', 'bool', { codecRef: { codecId: 'pg/bool@1' } }),
          col('archivado_en', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('iata', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('icao', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('nombre', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('pais_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('protegido_manualmente', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'aeropuertos',
        columns: [
          col('archivado_en', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('ciudad', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('iata', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('icao', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('latitud', 'float8', { notNull: true, codecRef: { codecId: 'pg/float8@1' } }),
          col('longitud', 'float8', { notNull: true, codecRef: { codecId: 'pg/float8@1' } }),
          col('nombre', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('pais_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('protegido_manualmente', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('ubicacion', 'geography(Point,4326)', {
            codecRef: { codecId: 'sql/raw@1', typeParams: { sql: 'geography(Point,4326)' } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'ck_aeropuertos_coordenadas_check_b3268cad',
            sql`(((latitud >= ('-90'::integer)::double precision) AND (latitud <= (90)::double precision)) AND ((longitud >= ('-180'::integer)::double precision) AND (longitud <= (180)::double precision)))`,
          ),
          checkExpression('ck_aeropuertos_ubicacion_check_32670bcc', sql`(ubicacion IS NOT NULL)`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'ejecuciones',
        columns: [
          col('checksum_fuente', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('clave_disparo', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('creado_en', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('ejecucion_bloqueante_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('estado', 'text', {
            notNull: true,
            default: lit('pending'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('filas_descartadas', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('filas_insertadas', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('filas_procesadas', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('filas_totales', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('finalizado_en', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('iniciado_en', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('instantanea_configuracion', 'jsonb', { codecRef: { codecId: 'pg/jsonb@1' } }),
          col('intento', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('mensaje_error', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('periodo', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('resultado', 'jsonb', { codecRef: { codecId: 'pg/jsonb@1' } }),
          col('servicio_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('solicitante_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('uri_fuente', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'ck_ejecuciones_checksum_check_482fb8b1',
            sql`((checksum_fuente IS NULL) OR (checksum_fuente ~ '^[0-9a-fA-F]{64}$'::text))`,
          ),
          checkExpression(
            'ck_ejecuciones_completada_check_739befef',
            sql`((estado <> 'completed'::text) OR ((iniciado_en IS NOT NULL) AND (finalizado_en IS NOT NULL) AND ((filas_totales)::bigint = ((filas_procesadas)::bigint + filas_descartadas))))`,
          ),
          checkExpression(
            'ck_ejecuciones_filas_check_3d25849d',
            sql`((filas_totales >= 0) AND (filas_procesadas >= 0) AND (filas_descartadas >= 0) AND (filas_insertadas >= 0) AND (filas_insertadas <= filas_procesadas) AND (((filas_procesadas)::bigint + filas_descartadas) <= filas_totales))`,
          ),
          checkExpression('ck_ejecuciones_intento_check_b1eaf968', sql`(intento >= 0)`),
          checkExpression(
            'ck_ejecuciones_omitida_check_2defac59',
            sql`((estado = 'omitted'::text) = (ejecucion_bloqueante_id IS NOT NULL))`,
          ),
          checkExpression(
            'ck_ejecuciones_tiempos_check_882e7391',
            sql`((finalizado_en IS NULL) OR ((iniciado_en IS NOT NULL) AND (finalizado_en >= iniciado_en)))`,
          ),
          checkExpression(
            'ck_ejecuciones_uri_check_1b732166',
            sql`((uri_fuente IS NULL) OR ((length(btrim(uri_fuente)) > 0) AND (uri_fuente !~ '://[^/]*@|[?#]'::text)))`,
          ),
          checkExpression(
            'ejecuciones_estado_check_ab187b37',
            sql`"estado" IN ('pending', 'running', 'ready', 'completed', 'failed', 'omitted')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'eventos_ejecucion',
        columns: [
          col('creado_en', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('ejecucion_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('intento', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('mensaje', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('nivel', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('ck_eventos_ejecucion_intento_check_b1eaf968', sql`(intento >= 0)`),
          checkExpression(
            'ck_eventos_ejecucion_mensaje_check_60bb8f13',
            sql`(length(btrim(mensaje)) > 0)`,
          ),
          checkExpression(
            'eventos_ejecucion_nivel_check_6e38eb13',
            sql`"nivel" IN ('info', 'success', 'warn', 'error')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'identidades_aerolinea',
        columns: [
          col('aerolinea_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('identificador', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('observacion', 'jsonb', { notNull: true, codecRef: { codecId: 'pg/jsonb@1' } }),
          col('proveedor', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['proveedor', 'identificador']),
          checkExpression(
            'identidades_aerolinea_proveedor_check_e2567dc0',
            sql`"proveedor" IN ('OpenFlights', 'OurAirports', 'OAG', 'BTS', 'ANAC', 'EUROCONTROL', 'Personalizado')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'identidades_aeropuerto',
        columns: [
          col('aeropuerto_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('identificador', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('observacion', 'jsonb', { notNull: true, codecRef: { codecId: 'pg/jsonb@1' } }),
          col('proveedor', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('rechazado_en', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['proveedor', 'identificador']),
          checkExpression(
            'identidades_aeropuerto_proveedor_check_e2567dc0',
            sql`"proveedor" IN ('OpenFlights', 'OurAirports', 'OAG', 'BTS', 'ANAC', 'EUROCONTROL', 'Personalizado')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'indicadores_externos',
        columns: [
          col('ambito', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('desde', 'date', { notNull: true, codecRef: { codecId: 'pg/date-string@1' } }),
          col('ejecucion_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('entidad', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('granularidad', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('hasta', 'date', { notNull: true, codecRef: { codecId: 'pg/date-string@1' } }),
          col('nombre', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('valores', 'jsonb', { notNull: true, codecRef: { codecId: 'pg/jsonb@1' } }),
        ],
        constraints: [primaryKey(['ejecucion_id', 'ambito', 'entidad', 'granularidad', 'hasta'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'metricas_ruta',
        columns: [
          col('actualizado_en', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('aerolinea_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('demora_llegada_total_minutos', 'int8', {
            notNull: true,
            default: lit('0'),
            codecRef: { codecId: 'pg/int8@1' },
          }),
          col('destino_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('ejecucion_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('error_actualizacion', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('fuentes', 'jsonb', {
            notNull: true,
            default: fn(sql`'[]'::jsonb`),
            codecRef: { codecId: 'pg/jsonb@1' },
          }),
          col('origen_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('pendiente', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('periodo', 'date', { notNull: true, codecRef: { codecId: 'pg/date-string@1' } }),
          col('vuelos_cancelados', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('vuelos_desviados', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('vuelos_puntuales', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('vuelos_sin_estado', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('vuelos_sin_evidencia', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('vuelos_totales', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['origen_id', 'destino_id', 'aerolinea_id', 'periodo'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'movimientos_aeropuerto',
        columns: [
          col('aeropuerto', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('calidad', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('clase', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('clasificacion', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('destino', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('ejecucion_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('fecha_utc', 'timestamp(6)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 6 } },
          }),
          col('movimiento', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('numero_fila', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('operador', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('origen', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['ejecucion_id', 'numero_fila'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'muestras_descartadas',
        columns: [
          col('campo', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('creado_en', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('ejecucion_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('intento', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('motivo', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('muestra_original', 'character varying(4096)', {
            notNull: true,
            codecRef: { codecId: 'sql/varchar@1', typeParams: { length: 4096 } },
          }),
          col('numero_fila', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('ck_muestras_descartadas_fila_check_a4e5a614', sql`(numero_fila > 0)`),
          checkExpression('ck_muestras_descartadas_intento_check_b1eaf968', sql`(intento >= 0)`),
          checkExpression(
            'ck_muestras_descartadas_motivo_check_774770df',
            sql`(length(btrim(motivo)) > 0)`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'ofertas_ruta',
        columns: [
          col('aerolinea_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('archivado_en', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('clave_importacion', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('codigo_aerolinea', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('codigo_compartido', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('escalas', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('protegido_manualmente', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('ruta_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'paises',
        columns: [
          col('codigo_iso', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('nombre', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'preparacion_bts',
        columns: [
          col('ejecucion_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('identidad', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('numero_fila', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('observacion', 'jsonb', { notNull: true, codecRef: { codecId: 'pg/jsonb@1' } }),
        ],
        constraints: [primaryKey(['ejecucion_id', 'identidad'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'publicaciones',
        columns: [
          col('ejecucion_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('periodo', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('publicado_en', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('servicio_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'rutas',
        columns: [
          col('archivado_en', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('destino_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('origen_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('protegido_manualmente', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'servicios',
        columns: [
          col('actualizado_en', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('archivado_en', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('configuracion', 'jsonb', { notNull: true, codecRef: { codecId: 'pg/jsonb@1' } }),
          col('creado_en', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('descripcion', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('entidad_destino', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('es_sistema', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('expresion_cron', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('nombre', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('pausado', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('proveedor', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('zona_horaria', 'text', {
            notNull: true,
            default: lit('UTC'),
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'ck_servicios_configuracion_check_36cc707e',
            sql`(jsonb_typeof(configuracion) = 'object'::text)`,
          ),
          checkExpression('ck_servicios_nombre_check_718f130a', sql`(length(btrim(nombre)) > 0)`),
          checkExpression(
            'servicios_entidad_destino_check_5dc3c271',
            sql`"entidad_destino" IN ('paises', 'aeropuertos', 'aerolineas', 'rutas', 'otp_metrics', 'actividad', 'indicadores')`,
          ),
          checkExpression(
            'servicios_proveedor_check_e2567dc0',
            sql`"proveedor" IN ('OpenFlights', 'OurAirports', 'OAG', 'BTS', 'ANAC', 'EUROCONTROL', 'Personalizado')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'usuarios',
        columns: [
          col('actualizado_en', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('correo', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('creado_en', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-string@1', typeParams: { precision: 3 } },
          }),
          col('hash_contrasena', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('rol', 'text', {
            notNull: true,
            default: lit('OPERATOR'),
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'ck_users_email_canonical_check_c2e1aa8e',
            sql`((correo = lower(btrim(correo, ((((((((((((((((((((((((chr(9) || chr(10)) || chr(11)) || chr(12)) || chr(13)) || chr(32)) || chr(160)) || chr(5760)) || chr(8192)) || chr(8193)) || chr(8194)) || chr(8195)) || chr(8196)) || chr(8197)) || chr(8198)) || chr(8199)) || chr(8200)) || chr(8201)) || chr(8202)) || chr(8232)) || chr(8233)) || chr(8239)) || chr(8287)) || chr(12288)) || chr(65279))))) AND (correo <> ''::text))`,
          ),
          checkExpression('usuarios_rol_check_09f07379', sql`"rol" IN ('ADMIN', 'OPERATOR')`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'vuelos',
        columns: [
          col('aerolinea_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('demora_llegada_minutos', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('destino_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('ejecucion_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('estado', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('fecha_vuelo', 'date', { notNull: true, codecRef: { codecId: 'pg/date-string@1' } }),
          col('horarios', 'jsonb', { codecRef: { codecId: 'pg/jsonb@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id_registro_fuente', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('numero_vuelo', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('origen_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'vuelos_estado_check_836f7a26',
            sql`"estado" IN ('ARRIVED', 'CANCELLED', 'DIVERTED', 'UNKNOWN')`,
          ),
        ],
      }),
      this.addUnique({
        schema: 'public',
        table: 'ejecuciones',
        constraint: 'ejecuciones_clave_disparo_key',
        columns: ['clave_disparo'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'ofertas_ruta',
        constraint: 'ofertas_ruta_clave_importacion_key',
        columns: ['clave_importacion'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'ofertas_ruta',
        constraint: 'ofertas_ruta_identidad_key',
        columns: ['ruta_id', 'aerolinea_id', 'codigo_aerolinea', 'codigo_compartido', 'escalas'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'paises',
        constraint: 'paises_nombre_key',
        columns: ['nombre'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'publicaciones',
        constraint: 'publicaciones_servicio_periodo_key',
        columns: ['servicio_id', 'periodo'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'rutas',
        constraint: 'rutas_extremos_key',
        columns: ['origen_id', 'destino_id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'usuarios',
        constraint: 'usuarios_correo_key',
        columns: ['correo'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'vuelos',
        constraint: 'vuelos_ejecucion_registro_key',
        columns: ['ejecucion_id', 'id_registro_fuente'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'aerolineas',
        index: 'aerolineas_iata_idx',
        columns: ['iata'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'aerolineas',
        index: 'aerolineas_icao_idx',
        columns: ['icao'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'aerolineas',
        index: 'aerolineas_pais_idx',
        columns: ['pais_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'aeropuertos',
        index: 'aeropuertos_iata_idx',
        columns: ['iata'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'aeropuertos',
        index: 'aeropuertos_icao_idx',
        columns: ['icao'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'aeropuertos',
        index: 'aeropuertos_pais_idx',
        columns: ['pais_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'aeropuertos',
        index: 'aeropuertos_ubicacion_idx',
        columns: ['ubicacion'],
        extras: { type: 'gist' },
      }),
      this.createIndex({
        schema: 'public',
        table: 'ejecuciones',
        index: 'ejecuciones_estado_idx',
        columns: ['estado'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ejecuciones',
        index: 'ejecuciones_servicio_idx',
        columns: ['servicio_id', 'creado_en'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ejecuciones',
        index: 'ejecuciones_solicitante_idx',
        columns: ['solicitante_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'eventos_ejecucion',
        index: 'eventos_ejecucion_idx',
        columns: ['ejecucion_id', 'creado_en'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'identidades_aerolinea',
        index: 'identidades_aerolinea_aerolinea_idx',
        columns: ['aerolinea_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'identidades_aeropuerto',
        index: 'identidades_aeropuerto_aeropuerto_idx',
        columns: ['aeropuerto_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'identidades_aeropuerto',
        index: 'identidades_aeropuerto_pendientes_idx',
        columns: ['proveedor', 'rechazado_en'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'indicadores_externos',
        index: 'indicadores_externos_consulta_idx',
        columns: ['ambito', 'entidad', 'granularidad', 'hasta'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'metricas_ruta',
        index: 'metricas_ruta_aerolinea_idx',
        columns: ['aerolinea_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'metricas_ruta',
        index: 'metricas_ruta_destino_idx',
        columns: ['destino_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'metricas_ruta',
        index: 'metricas_ruta_ejecucion_id_idx_00b4a0a0',
        columns: ['ejecucion_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'metricas_ruta',
        index: 'metricas_ruta_periodo_idx',
        columns: ['periodo'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'movimientos_aeropuerto',
        index: 'movimientos_aeropuerto_filtros_idx',
        columns: ['ejecucion_id', 'aeropuerto', 'operador', 'clasificacion'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'muestras_descartadas',
        index: 'muestras_descartadas_ejecucion_idx',
        columns: ['ejecucion_id', 'numero_fila'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ofertas_ruta',
        index: 'ofertas_ruta_aerolinea_idx',
        columns: ['aerolinea_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'publicaciones',
        index: 'publicaciones_ejecucion_id_idx_00b4a0a0',
        columns: ['ejecucion_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'rutas',
        index: 'rutas_destino_idx',
        columns: ['destino_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'servicios',
        index: 'servicios_proveedor_idx',
        columns: ['proveedor', 'archivado_en'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'vuelos',
        index: 'vuelos_aerolinea_idx',
        columns: ['aerolinea_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'vuelos',
        index: 'vuelos_consulta_idx',
        columns: ['origen_id', 'destino_id', 'aerolinea_id', 'fecha_vuelo'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'vuelos',
        index: 'vuelos_destino_idx',
        columns: ['destino_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'vuelos',
        index: 'vuelos_fecha_idx',
        columns: ['fecha_vuelo'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'aerolineas',
        foreignKey: {
          name: 'aerolineas_pais_id_fkey',
          columns: ['pais_id'],
          references: { schema: 'public', table: 'paises', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'aeropuertos',
        foreignKey: {
          name: 'aeropuertos_pais_id_fkey',
          columns: ['pais_id'],
          references: { schema: 'public', table: 'paises', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ejecuciones',
        foreignKey: {
          name: 'ejecuciones_servicio_id_fkey',
          columns: ['servicio_id'],
          references: { schema: 'public', table: 'servicios', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ejecuciones',
        foreignKey: {
          name: 'ejecuciones_solicitante_id_fkey',
          columns: ['solicitante_id'],
          references: { schema: 'public', table: 'usuarios', columns: ['id'] },
          onDelete: 'setNull',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ejecuciones',
        foreignKey: {
          name: 'ejecuciones_ejecucion_bloqueante_id_fkey',
          columns: ['ejecucion_bloqueante_id'],
          references: { schema: 'public', table: 'ejecuciones', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'eventos_ejecucion',
        foreignKey: {
          name: 'eventos_ejecucion_ejecucion_id_fkey',
          columns: ['ejecucion_id'],
          references: { schema: 'public', table: 'ejecuciones', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'identidades_aerolinea',
        foreignKey: {
          name: 'identidades_aerolinea_aerolinea_id_fkey',
          columns: ['aerolinea_id'],
          references: { schema: 'public', table: 'aerolineas', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'identidades_aeropuerto',
        foreignKey: {
          name: 'identidades_aeropuerto_aeropuerto_id_fkey',
          columns: ['aeropuerto_id'],
          references: { schema: 'public', table: 'aeropuertos', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'indicadores_externos',
        foreignKey: {
          name: 'indicadores_externos_ejecucion_id_fkey',
          columns: ['ejecucion_id'],
          references: { schema: 'public', table: 'ejecuciones', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'metricas_ruta',
        foreignKey: {
          name: 'metricas_ruta_origen_id_fkey',
          columns: ['origen_id'],
          references: { schema: 'public', table: 'aeropuertos', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'metricas_ruta',
        foreignKey: {
          name: 'metricas_ruta_destino_id_fkey',
          columns: ['destino_id'],
          references: { schema: 'public', table: 'aeropuertos', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'metricas_ruta',
        foreignKey: {
          name: 'metricas_ruta_aerolinea_id_fkey',
          columns: ['aerolinea_id'],
          references: { schema: 'public', table: 'aerolineas', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'metricas_ruta',
        foreignKey: {
          name: 'metricas_ruta_ejecucion_id_fkey',
          columns: ['ejecucion_id'],
          references: { schema: 'public', table: 'ejecuciones', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'movimientos_aeropuerto',
        foreignKey: {
          name: 'movimientos_aeropuerto_ejecucion_id_fkey',
          columns: ['ejecucion_id'],
          references: { schema: 'public', table: 'ejecuciones', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'muestras_descartadas',
        foreignKey: {
          name: 'muestras_descartadas_ejecucion_id_fkey',
          columns: ['ejecucion_id'],
          references: { schema: 'public', table: 'ejecuciones', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ofertas_ruta',
        foreignKey: {
          name: 'ofertas_ruta_ruta_id_fkey',
          columns: ['ruta_id'],
          references: { schema: 'public', table: 'rutas', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ofertas_ruta',
        foreignKey: {
          name: 'ofertas_ruta_aerolinea_id_fkey',
          columns: ['aerolinea_id'],
          references: { schema: 'public', table: 'aerolineas', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'preparacion_bts',
        foreignKey: {
          name: 'preparacion_bts_ejecucion_id_fkey',
          columns: ['ejecucion_id'],
          references: { schema: 'public', table: 'ejecuciones', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'publicaciones',
        foreignKey: {
          name: 'publicaciones_servicio_id_fkey',
          columns: ['servicio_id'],
          references: { schema: 'public', table: 'servicios', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'publicaciones',
        foreignKey: {
          name: 'publicaciones_ejecucion_id_fkey',
          columns: ['ejecucion_id'],
          references: { schema: 'public', table: 'ejecuciones', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'rutas',
        foreignKey: {
          name: 'rutas_origen_id_fkey',
          columns: ['origen_id'],
          references: { schema: 'public', table: 'aeropuertos', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'rutas',
        foreignKey: {
          name: 'rutas_destino_id_fkey',
          columns: ['destino_id'],
          references: { schema: 'public', table: 'aeropuertos', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'vuelos',
        foreignKey: {
          name: 'vuelos_ejecucion_id_fkey',
          columns: ['ejecucion_id'],
          references: { schema: 'public', table: 'ejecuciones', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'vuelos',
        foreignKey: {
          name: 'vuelos_origen_id_fkey',
          columns: ['origen_id'],
          references: { schema: 'public', table: 'aeropuertos', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'vuelos',
        foreignKey: {
          name: 'vuelos_destino_id_fkey',
          columns: ['destino_id'],
          references: { schema: 'public', table: 'aeropuertos', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'vuelos',
        foreignKey: {
          name: 'vuelos_aerolinea_id_fkey',
          columns: ['aerolinea_id'],
          references: { schema: 'public', table: 'aerolineas', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      // El contrato no expresa UNIQUE NULLS NOT DISTINCT.
      rawSql({
        id: 'unique.ofertas_ruta_identidad_key',
        label: 'UNIQUE NULLS NOT DISTINCT en ofertas_ruta',
        operationClass: 'widening',
        target: { id: 'postgres' },
        precheck: [],
        execute: [
          { description: 'UNIQUE NULLS NOT DISTINCT en ofertas_ruta', sql: 'ALTER TABLE ofertas_ruta DROP CONSTRAINT ofertas_ruta_identidad_key' },
          { description: 'UNIQUE NULLS NOT DISTINCT en ofertas_ruta', sql: 'ALTER TABLE ofertas_ruta ADD CONSTRAINT ofertas_ruta_identidad_key UNIQUE NULLS NOT DISTINCT (ruta_id, aerolinea_id, codigo_aerolinea, codigo_compartido, escalas)' },
        ],
        postcheck: [],
      }),
      rawSql({
        id: 'unique.publicaciones_servicio_periodo_key',
        label: 'UNIQUE NULLS NOT DISTINCT en publicaciones',
        operationClass: 'widening',
        target: { id: 'postgres' },
        precheck: [],
        execute: [
          { description: 'UNIQUE NULLS NOT DISTINCT en publicaciones', sql: 'ALTER TABLE publicaciones DROP CONSTRAINT publicaciones_servicio_periodo_key' },
          { description: 'UNIQUE NULLS NOT DISTINCT en publicaciones', sql: 'ALTER TABLE publicaciones ADD CONSTRAINT publicaciones_servicio_periodo_key UNIQUE NULLS NOT DISTINCT (servicio_id, periodo)' },
        ],
        postcheck: [],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
