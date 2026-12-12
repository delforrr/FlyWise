import type { CargaFuente, CausaFallo } from '../types/fuente';
import { formatearFechaHora } from './formato';

export interface PresentacionCarga {
  titulo: string;
  /** Qué hacer; vacío cuando no hace falta nada. */
  accion: string;
  etiqueta: string;
  color: 'success' | 'info' | 'warning' | 'error';
  icono: string;
}

const CAUSAS: Record<CausaFallo, Pick<PresentacionCarga, 'titulo' | 'accion'>> = {
  NO_PUBLICADO: { titulo: 'La fuente todavía no publicó ese período', accion: 'Se conserva lo publicado. Volvé a intentar cuando la fuente lo publique.' },
  FUENTE_NO_DISPONIBLE: { titulo: 'No se pudo acceder a la fuente', accion: 'Revisá la configuración y reintentá en unos minutos.' },
  FORMATO_INVALIDO: { titulo: 'La fuente entregó un formato inesperado', accion: 'Revisá la ficha configurada; si es correcta, el formato cambió y hay que adaptar la carga.' },
  DESCARTES: { titulo: 'La carga tiene filas rechazadas', accion: 'Revisá los descartes en la pestaña Historial. Se conserva la publicación anterior.' },
  CUOTA: { titulo: 'Se agotó la cuota de la fuente', accion: 'Reintentá cuando se renueve.' },
  INTERNO: { titulo: 'La carga falló', accion: 'Revisá el detalle en el historial y reintentá.' },
};

const EN_CURSO = {
  pending: { titulo: 'Carga en cola', etiqueta: 'En cola', icono: 'i-lucide-clock' },
  running: { titulo: 'Carga en curso', etiqueta: 'En curso', icono: 'i-lucide-loader-circle' },
  ready: { titulo: 'Datos listos, publicando', etiqueta: 'Publicando', icono: 'i-lucide-loader-circle' },
} as const;

export const cargaEnCurso = (carga: CargaFuente | null | undefined) =>
  !!carga && carga.estado in EN_CURSO;

/**
 * `reanudaEn`: hasta cuándo la fuente pidió esperar por su cuota. Una carga en curso que espera no
 * avanza: se presenta en pausa, con la fecha en que sigue sola, y no como si estuviera trabajando.
 */
export function presentarCarga({ estado, causa }: CargaFuente, reanudaEn?: string | null): PresentacionCarga {
  if (reanudaEn && estado in EN_CURSO)
    return {
      titulo: 'Carga en espera de cuota',
      accion: `Sigue sola el ${formatearFechaHora(reanudaEn)}, cuando se renueve la cuota. Lo leído se conserva.`,
      etiqueta: 'En espera',
      color: 'warning',
      icono: 'i-lucide-hourglass',
    };
  if (estado === 'completed')
    return { titulo: 'Última carga publicada', accion: '', etiqueta: 'Publicada', color: 'success', icono: 'i-lucide-circle-check' };
  if (estado === 'failed') {
    const noPublicado = causa === 'NO_PUBLICADO';
    return {
      ...CAUSAS[causa ?? 'INTERNO'],
      etiqueta: noPublicado ? 'No publicado' : 'Falló',
      color: noPublicado || causa === 'CUOTA' ? 'warning' : 'error',
      icono: noPublicado ? 'i-lucide-calendar-x' : 'i-lucide-circle-alert',
    };
  }
  return { ...EN_CURSO[estado], accion: '', color: 'info' };
}
