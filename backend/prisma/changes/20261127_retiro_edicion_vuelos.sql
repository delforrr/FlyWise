-- T14: retira las columnas de la edición manual de vuelos y su historial.
-- Requisitos verificados antes de aplicar: ninguna fila archivada, protegida,
-- con versión distinta de 1 ni con fuente 'Administrativa'. historial_vuelos y
-- ultima_observacion solo contenían instantáneas de importación, reconstruibles
-- desde las fuentes.
BEGIN;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.vuelos
    WHERE archivado_en IS NOT NULL OR protegido_manualmente OR version <> 1
       OR fuente = 'Administrativa'
  ) THEN
    RAISE EXCEPTION 'Hay vuelos archivados, protegidos, editados o administrativos: resolver su destino antes de retirar las columnas';
  END IF;
END $$;
DROP TABLE public.historial_vuelos;
ALTER TABLE public.vuelos
  DROP COLUMN version,
  DROP COLUMN protegido_manualmente,
  DROP COLUMN ultima_observacion,
  DROP COLUMN archivado_en;
COMMIT;
