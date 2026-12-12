import { createDatabase } from '../src/infraestructura/postgres/db.js';

describe('Reglas propias fuera de PostgreSQL', () => {
  const db = createDatabase();
  afterAll(() => db.close());
  it('conserva la integridad estructural y retira reglas y objetos propios', async () => {
    const [schema] = await db.query(
      db.raw.sql`
      SELECT
        EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'postgis') AS postgis,
        (SELECT count(*)::int FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
         WHERE n.nspname='public' AND NOT EXISTS (
           SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid
           AND d.refclassid='pg_extension'::regclass AND d.deptype='e'
         )) AS funciones,
        (SELECT count(*)::int FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
         JOIN pg_namespace n ON n.oid=c.relnamespace
         WHERE n.nspname='public' AND NOT t.tgisinternal) AS triggers,
        (SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
         WHERE n.nspname='public' AND c.relkind IN ('v', 'm') AND NOT EXISTS (
           SELECT 1 FROM pg_depend d WHERE d.classid='pg_class'::regclass AND d.objid=c.oid
           AND d.refclassid='pg_extension'::regclass AND d.deptype='e'
         )) AS vistas,
        (SELECT jsonb_agg(pc.conname ORDER BY pc.conname COLLATE "C")
         FROM pg_constraint pc JOIN pg_namespace n ON n.oid=pc.connamespace
         WHERE n.nspname='public' AND pc.contype='c') AS checks
    `
        .returnsRow({
          postgis: 'pg/bool@1',
          funciones: 'pg/int4@1',
          triggers: 'pg/int4@1',
          vistas: 'pg/int4@1',
          checks: 'pg/jsonb@1',
        })
        .build(),
    );
    expect(schema).toEqual({
      postgis: true,
      funciones: 0,
      triggers: 0,
      vistas: 0,
      // Restricciones del contrato emitido (instalación con `npm run db:migrar`).
      checks: [
        'ck_aeropuertos_coordenadas_check_b3268cad',
        'ck_aeropuertos_ubicacion_check_32670bcc',
        'ck_ejecuciones_checksum_check_482fb8b1',
        'ck_ejecuciones_completada_check_739befef',
        'ck_ejecuciones_excluidas_check_12fa13d8',
        'ck_ejecuciones_filas_check_3d25849d',
        'ck_ejecuciones_intento_check_b1eaf968',
        'ck_ejecuciones_omitida_check_2defac59',
        'ck_ejecuciones_tiempos_check_882e7391',
        'ck_ejecuciones_uri_check_1b732166',
        'ck_eventos_ejecucion_intento_check_b1eaf968',
        'ck_eventos_ejecucion_mensaje_check_60bb8f13',
        'ck_muestras_descartadas_fila_check_a4e5a614',
        'ck_muestras_descartadas_intento_check_b1eaf968',
        'ck_muestras_descartadas_motivo_check_774770df',
        'ck_servicios_configuracion_check_36cc707e',
        'ck_servicios_nombre_check_718f130a',
        'ck_servicios_slug_check_b8846fb6',
        'ck_users_email_canonical_check_c2e1aa8e',
        'ejecuciones_estado_check_ab187b37',
        'eventos_ejecucion_nivel_check_6e38eb13',
        'identidades_aerolinea_proveedor_check_37133901',
        'identidades_aeropuerto_proveedor_check_37133901',
        'servicios_entidad_destino_check_5dc3c271',
        'servicios_proveedor_check_37133901',
        'spatial_ref_sys_srid_check',
        'usuarios_rol_check_09f07379',
        'vuelos_estado_check_836f7a26',
      ],
    });
  });
});
