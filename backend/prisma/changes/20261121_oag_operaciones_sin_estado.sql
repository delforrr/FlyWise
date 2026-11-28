BEGIN;
ALTER TABLE public.vuelos
  DROP CONSTRAINT IF EXISTS flights_status_check_e5231ad4,
  DROP CONSTRAINT IF EXISTS vuelos_estado_check_13a8eb53,
  ADD CONSTRAINT vuelos_estado_check_836f7a26
    CHECK (estado IN ('ARRIVED', 'CANCELLED', 'DIVERTED', 'UNKNOWN'));

ALTER TABLE public.metricas_ruta
  ADD COLUMN vuelos_sin_estado integer NOT NULL DEFAULT 0;
COMMIT;
