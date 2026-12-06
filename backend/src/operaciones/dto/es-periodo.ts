import { Matches } from 'class-validator';
import { PATRON_PERIODO } from '../dominio/periodos.js';

/** Valida un periodo mensual `AAAA-MM`. */
export function EsPeriodo() {
  return Matches(PATRON_PERIODO);
}
