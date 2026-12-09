import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import TarjetaCiudad from '../../app/features/turismo/components/TarjetaCiudad.vue';
import { ciudadIndice } from './fixtures';
import { stubsUi } from './stubs';

const foto = {
  url: 'https://upload.wikimedia.org/x/960px-M.jpg', ancho: 960, alto: 640,
  pagina: 'https://commons.wikimedia.org/wiki/File:M.jpg', autor: 'Autor', licencia: 'CC BY-SA 4.0', licenciaUrl: null,
};
const montar = (extra = {}) => mount(TarjetaCiudad, {
  props: { ciudad: ciudadIndice('DME', 'Moscow', { pais: 'Russia', codigoIsoPais: 'RU', ...extra }) },
  global: { stubs: stubsUi },
});

describe('TarjetaCiudad', () => {
  it('usa el nombre de Wikidata y el país en español, con bandera decorativa', () => {
    const wrapper = montar({ nombreEs: 'Moscú' });
    expect(wrapper.text()).toContain('Moscú');
    expect(wrapper.text()).toContain('Rusia');
    expect(wrapper.find('u-icon-stub[name="i-flagpack-ru"]').attributes('aria-hidden')).toBe('true');
    expect(wrapper.get('a').attributes('href')).toBe('/destinos/DME');
  });

  it('sin foto muestra el IATA de marca de agua; con foto, la imagen decorativa', async () => {
    expect(montar().find('img').exists()).toBe(false);
    expect(montar().text()).toContain('Moscow');
    const conFoto = montar({ foto });
    expect(conFoto.get('img').attributes('alt')).toBe('');
    // Una foto rota vuelve al diseño sin foto para que el texto se lea.
    await conFoto.get('img').trigger('error');
    expect(conFoto.find('img').exists()).toBe(false);
  });
});
