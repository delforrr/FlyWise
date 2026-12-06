import { esPeriodo } from '../../operaciones/dominio/periodos.js';

export function urlBts(periodo: string) {
  const [year, month] = periodo.split('-');
  return `https://www.transtats.bts.gov/PREZIP/On_Time_Reporting_Carrier_On_Time_Performance_1987_present_${year}_${Number(month)}.zip`;
}

export function periodoDe(job: { periodo: string | null }) {
  const periodo = job.periodo;
  return periodo && esPeriodo(periodo) ? periodo : null;
}
