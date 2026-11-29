/** Atajos de cámara del mapa: única fuente de sus teclas para el manual y la paleta de comandos. */
export const ATAJOS_MAPA = {
  alternar3D: { tecla: 'M', titulo: 'Alternar perspectiva 2D / 3D', detalle: '36° pitch o cenital plano' },
  orientarNorte: { tecla: 'N', titulo: 'Orientar rumbo al Norte', detalle: 'Norte magnético (0°)' },
  encuadrar: { tecla: 'F', titulo: 'Reencuadrar cámara', detalle: 'Ajusta a la ruta o hub (Fit View)' },
  limpiarSeleccion: { tecla: 'Esc', titulo: 'Limpiar selección activa', detalle: 'Deseleccionar y resetear mapa' },
} as const;

export interface AtajoSistema {
  titulo: string;
  detalle: string;
  /** Combinaciones equivalentes; cada una es la secuencia de teclas que se pulsan juntas. */
  combinaciones: string[][];
}

/** Atajos globales de la interfaz, fuera del mapa. */
export const ATAJOS_SISTEMA: AtajoSistema[] = [
  { titulo: 'Command Palette', detalle: 'Abrir Command Palette', combinaciones: [['⌘', 'K'], ['Ctrl', 'K']] },
  { titulo: 'Manual de atajos', detalle: 'Abrir / cerrar este manual', combinaciones: [['?']] },
];

/** Tecla para abrir y cerrar el manual de atajos. */
export const TECLA_MANUAL = '?';
