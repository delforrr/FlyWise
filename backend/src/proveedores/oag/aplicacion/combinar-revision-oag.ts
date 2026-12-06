import type { VueloResuelto } from './alcance-oag.js';

/** A igual revisión, gana el que trae resultado cuando el otro no, o el que completa la demora. */
function completaAlPrevio(actual: VueloResuelto, previa: VueloResuelto) {
  if (actual.estado === null) return false;
  if (previa.estado === null) return true;
  return (
    actual.estado === 'ARRIVED' &&
    previa.estado === 'ARRIVED' &&
    previa.demoraLlegadaMinutos === null &&
    actual.demoraLlegadaMinutos !== null
  );
}

function reemplazaAlPrevio(actual: VueloResuelto, previa: VueloResuelto) {
  if (actual.revision !== previa.revision)
    return actual.revision > previa.revision;
  return completaAlPrevio(actual, previa);
}

/** Solo se combinan horarios de la misma operación (misma fecha, número y resultado). */
function esMismaOperacion(a: VueloResuelto, b: VueloResuelto) {
  return (
    a.fechaVuelo === b.fechaVuelo &&
    a.numeroVuelo === b.numeroVuelo &&
    a.estado === b.estado
  );
}

type Horarios = NonNullable<VueloResuelto['horarios']>;

function combinarHorarios(a: Horarios, b: Horarios): Horarios {
  const faltaSalidaProgramada =
    a.salidaProgramadaUtc === null && b.salidaProgramadaUtc !== null;
  return {
    ...a,
    ...(faltaSalidaProgramada && {
      salidaProgramadaUtc: b.salidaProgramadaUtc,
      desfaseOrigenMinutos: b.desfaseOrigenMinutos,
      evidenciaFecha: b.evidenciaFecha,
    }),
    salidaRealUtc: a.salidaRealUtc ?? b.salidaRealUtc,
    llegadaProgramadaUtc: a.llegadaProgramadaUtc ?? b.llegadaProgramadaUtc,
    llegadaRealUtc: a.llegadaRealUtc ?? b.llegadaRealUtc,
  };
}

export function combinarRevision(
  actual: VueloResuelto,
  previa?: VueloResuelto,
) {
  if (!previa) return actual;
  const [principal, secundaria] = reemplazaAlPrevio(actual, previa)
    ? [actual, previa]
    : [previa, actual];
  if (
    !principal.horarios ||
    !secundaria.horarios ||
    !esMismaOperacion(principal, secundaria)
  )
    return principal;
  return {
    ...principal,
    horarios: combinarHorarios(principal.horarios, secundaria.horarios),
    demoraLlegadaMinutos:
      principal.demoraLlegadaMinutos ?? secundaria.demoraLlegadaMinutos,
  };
}
