import type { Map } from 'maplibre-gl';
import type { CountryLocale } from '~/shared/composables/useCountryLocale';
import { localizeMapLabel } from './mapLabelLanguage';

/** Valor de `text-field` de una capa de símbolos del estilo base. */
type CampoTexto = NonNullable<Extract<ReturnType<Map['getStyle']>['layers'][number], { type: 'symbol' }>['layout']>['text-field'];

/**
 * Traduce los nombres del estilo base al idioma elegido. Conserva el `text-field` original de
 * cada capa para poder volver a traducir; un estilo nuevo (cambio de tema) reinicia el registro.
 * Devuelve la función que reaplica la traducción.
 */
export function crearLocalizadorEtiquetas(mapa: Map, idioma: () => CountryLocale) {
  const originales = new globalThis.Map<string, CampoTexto>();
  let pendiente = false;

  function traducir() {
    if (!mapa.isStyleLoaded()) {
      if (!pendiente) {
        pendiente = true;
        mapa.once('idle', () => { pendiente = false; traducir(); });
      }
      return;
    }
    for (const capa of mapa.getStyle().layers) {
      if (capa.type !== 'symbol' || capa.layout?.['text-field'] === undefined) continue;
      if (!originales.has(capa.id)) originales.set(capa.id, capa.layout['text-field']);
      const original = originales.get(capa.id);
      const traducido = localizeMapLabel(original, idioma());
      // localizeMapLabel conserva la forma de la expresión original de MapLibre.
      if (traducido !== original) mapa.setLayoutProperty(capa.id, 'text-field', traducido as CampoTexto);
    }
  }

  mapa.on('style.load', () => { originales.clear(); traducir(); });
  return traducir;
}
