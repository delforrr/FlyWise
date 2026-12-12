# Mapa de vuelos

Hay una sola instancia de MapLibre y Deck.gl. Su estado y los movimientos de cámara
viven en `useMapaCompartido`, que usan los controles del HUD y los atajos. Ese módulo
solo importa tipos de esas librerías, porque los controles y la página también se
renderizan en el servidor. `useFlightMap` agrega el motor: crea y destruye el mapa y
redibuja las capas. Lo usa solo `FlightMap.client.vue`. Los eventos del mapa y la
observación del perfil se crean en `initMap` y se detienen en `destroyMap`.

`npm run check:arquitectura` falla si un componente, página, plugin o middleware que
no sea `.client` llega a MapLibre o Deck.gl, directamente o a través de otros módulos.
Eso los metería en el bundle del servidor.

## Responsabilidades

| Archivo | Responsabilidad |
| --- | --- |
| `components/FlightMap.client.vue` | Contenedor DOM, montaje, dimensiones, sincronización reactiva y limpieza de sus RAF. |
| `composables/useMapaCompartido.ts` | Estado compartido del mapa y cámara (`useCamaraMapa`), sin MapLibre ni Deck.gl en tiempo de ejecución. |
| `composables/useFlightMap.ts` | Creación y destrucción del mapa y redibujado de capas (solo cliente). |
| `utils/maplibreRuntime.ts` | Worker empaquetado por Vite, creación de MapLibre y aplicación de capacidades gráficas. |
| `utils/mapUtils.ts` | Estilos del mapa base y colores OTP. |
| `utils/flightOverlay.ts` | Overlay de Deck.gl, resolución e interacción con rutas y aeropuertos. |
| `utils/mapLayers.ts` | Construcción de las capas de rutas, aeropuertos y etiquetas. |
| `composables/useMapPerformance.ts` | Detección de hardware y viewport; observación cancelable del perfil. |

`components/FlightMap.client.vue` observa selección, tema y perfil;
`composables/useCamaraMapa.ts` concentra los encuadres.

Tema y perfil actualizan el render sin reencuadrar. El zoom solo
regenera etiquetas cuando cruza el umbral de detalle; no reconstruye las capas en
cada frame. Los controles consumen el rumbo compartido.

MapLibre y Deck.gl usan canvas separados. Ambos deben aplicar el mismo límite de
DPR. En el perfil móvil se desactiva el picking automático; un clic o toque hace
una consulta explícita y conserva la selección. La opción `_pickable` de Deck.gl
es experimental: verificar ese comportamiento al actualizar la dependencia.

La caché de tiles usa el dimensionamiento automático de MapLibre según el
viewport. El mapa base sigue usando CARTO: alojar el JSON de estilo localmente
no elimina sus peticiones de tiles, fuentes y sprites.

MapLibre 6 requiere configurar su worker con `?worker&url` en Vite. Sin ello,
el canvas y los overlays pueden aparecer aunque la geografía nunca cargue.
Referencia: [instalación de MapLibre](https://maplibre.org/maplibre-gl-js/docs/).

## Verificación de rendimiento

El objetivo es un presupuesto de aproximadamente 16,7 ms por frame a 60 Hz.
Los tests de Vitest verifican decisiones y sincronización; no miden FPS de GPU.

Medir en un build de producción, con geografía visible y sin herramientas de
desarrollo abiertas. Repetir vista global, selección de hub, selección de ruta,
zoom y paneo, con caché fría y caliente. Registrar:

- Navegador, CPU/GPU, viewport, DPR nativo y DPR de ambos canvas.
- Cantidad de aeropuertos y rutas realmente dibujados.
- Cadencia media y percentil 95 de los intervalos entre frames; frames superiores a 25 ms.
- Tiempo de carga y errores de recursos o del worker.

Medir con un volumen de datos representativo: emular un viewport móvil en una GPU
de escritorio tampoco reemplaza medir un teléfono real. Conservar
selección, rutas y métricas al reducir resolución, etiquetas o decoración.
