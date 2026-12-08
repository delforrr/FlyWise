/*
 * Jerarquía de botones:
 * - Acción principal: UButton sin variante (sólido, primary).
 * - Acción secundaria con texto (actualizar, ver detalle, paginar, desplegar, quitar):
 *   variant="outline" con color="neutral" (o el semántico) e ícono.
 * - ghost / link: solo cancelar o cerrar, navegación, botones de solo ícono
 *   (cabeceras y filas de tabla) y controles del HUD del mapa.
 */
export default defineAppConfig({
  ui: {
    colors: {
      primary: 'sky',
      secondary: 'blue',
      tertiary: 'cyan',
      success: 'emerald',
      info: 'sky',
      warning: 'amber',
      error: 'red',
      neutral: 'slate',
    },
  },
})
