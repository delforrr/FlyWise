BEGIN;
CREATE TABLE disparos_etl (
    id text PRIMARY KEY,
    proceso_id text REFERENCES procesos_etl(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    periodo text,
    ejecucion_activa_id text,
    creado_en timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX disparos_etl_proceso_id_idx ON disparos_etl (proceso_id);
COMMIT;
