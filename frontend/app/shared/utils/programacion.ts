const DIAS = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];

const hora = (horas: string, minutos: string) => `${horas.padStart(2, '0')}:${minutos.padStart(2, '0')}`;

/** "America/Argentina/Buenos_Aires" → "Buenos Aires"; "UTC" se conserva. */
export function nombreZona(zona: string | null | undefined) {
  if (!zona || zona === 'UTC') return 'UTC';
  return zona.split('/').at(-1)!.replaceAll('_', ' ');
}

/**
 * Describe en lenguaje cotidiano una programación cron de cinco campos.
 * Cubre las cadencias que ofrece el formulario y las habituales; el resto se presenta como personalizada.
 */
export function describirProgramacion(cron: string | null | undefined, zona?: string | null) {
  const expresion = cron?.trim();
  if (!expresion) return 'Solo manual';
  const partes = expresion.split(/\s+/);
  if (partes.length !== 5) return 'Programación personalizada';
  const [minuto, horas, dia, mes, semana] = partes as [string, string, string, string, string];
  const enZona = `(hora ${nombreZona(zona)})`;
  const numero = /^\d{1,2}$/;

  const cada = /^\*\/(\d+)$/;
  if (cada.test(minuto) && [horas, dia, mes, semana].every((p) => p === '*'))
    return `Cada ${cada.exec(minuto)![1]} minutos`;
  if (numero.test(minuto) && cada.test(horas) && [dia, mes, semana].every((p) => p === '*'))
    return `Cada ${cada.exec(horas)![1]} horas`;

  if (!numero.test(minuto) || !numero.test(horas) || mes !== '*') return 'Programación personalizada';
  const aLas = `a las ${hora(horas, minuto)} ${enZona}`;
  if (dia === '*' && semana === '*') return `Todos los días ${aLas}`;
  if (dia === '*' && /^[0-6]$/.test(semana)) return `Los ${DIAS[Number(semana)]} ${aLas}`;
  if (numero.test(dia) && semana === '*') return `El día ${Number(dia)} de cada mes ${aLas}`;
  return 'Programación personalizada';
}

/** Filas de configuración de toda fuente programada: cuándo se carga y si está activa. */
export function filasProgramacion({ expresionCron, zonaHoraria, pausado }: { expresionCron: string; zonaHoraria: string; pausado: boolean }) {
  return [
    { dato: 'Programación', valor: describirProgramacion(expresionCron, zonaHoraria) },
    { dato: 'Estado', valor: pausado ? 'Pausada' : 'Activa' },
  ];
}
