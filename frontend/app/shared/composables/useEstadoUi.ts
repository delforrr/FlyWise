/**
 * Estado de interfaz compartido entre componentes que no se conocen entre sí. Cada clave de
 * `useState` tiene aquí su único dueño, que declara el valor inicial.
 */

/** Paleta de comandos (Ctrl/⌘ + K). */
export const usePaletaComandosAbierta = () => useState<boolean>('cockpit_command_palette_open', () => false);

/** Manual de atajos de teclado (?). */
export const useAtajosAbiertos = () => useState<boolean>('cockpit_shortcuts_modal', () => false);
