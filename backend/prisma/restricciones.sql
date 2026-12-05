-- Después de `prisma db init`: PSL no expresa UNIQUE NULLS NOT DISTINCT.
-- Se reemplazan las restricciones homónimas que crea el contrato, así `db verify` las reconoce.
BEGIN;
ALTER TABLE ofertas_ruta DROP CONSTRAINT ofertas_ruta_identidad_key;
ALTER TABLE ofertas_ruta ADD CONSTRAINT ofertas_ruta_identidad_key
  UNIQUE NULLS NOT DISTINCT (ruta_id, aerolinea_id, codigo_aerolinea, codigo_compartido, escalas);
ALTER TABLE publicaciones DROP CONSTRAINT publicaciones_servicio_periodo_key;
ALTER TABLE publicaciones ADD CONSTRAINT publicaciones_servicio_periodo_key
  UNIQUE NULLS NOT DISTINCT (servicio_id, periodo);
COMMIT;
