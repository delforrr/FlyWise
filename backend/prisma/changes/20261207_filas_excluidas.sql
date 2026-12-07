-- Descartes a propósito, separados de los errores (parte de filas_descartadas).
-- Las ejecuciones anteriores quedan en 0. Procedimiento y vuelta atrás: README.
BEGIN;

ALTER TABLE ejecuciones ADD COLUMN filas_excluidas integer NOT NULL DEFAULT 0;
ALTER TABLE ejecuciones ADD CONSTRAINT ck_ejecuciones_excluidas_check_12fa13d8
  CHECK ((filas_excluidas >= 0) AND (filas_excluidas <= filas_descartadas));

COMMIT;
