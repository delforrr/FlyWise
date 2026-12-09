import { fixtureTurismo } from '../../../test/helpers/fixtures-turismo.js';
import { interpretarImagen, urlInformacionImagen } from './commons.js';

describe('Commons', () => {
  it('pide la miniatura y la atribución del archivo', () => {
    const url = new URL(urlInformacionImagen('Buenos Aires banner.jpg'));
    expect(url.searchParams.get('titles')).toBe('File:Buenos Aires banner.jpg');
    expect(url.searchParams.get('iiprop')).toBe('url|extmetadata');
    expect(url.searchParams.get('iiurlwidth')).toBe('1600');
    expect(
      new URL(urlInformacionImagen('X.jpg', 960)).searchParams.get(
        'iiurlwidth',
      ),
    ).toBe('960');
  });

  it('interpreta la respuesta real: autor en texto plano y licencia', () => {
    expect(interpretarImagen(fixtureTurismo('commons-portada'))).toEqual({
      url: expect.stringMatching(
        /^https:\/\/thumb\.wikimedia\.org\/.*1920px-Argentina_Banner_6\.jpg/,
      ),
      ancho: 1600,
      alto: 228,
      pagina: 'https://commons.wikimedia.org/wiki/File:Argentina_Banner_6.jpg',
      autor: 'Pablo Dodda from Buenos Aires, Argentina',
      licencia: 'CC BY 2.0',
      licenciaUrl: 'https://creativecommons.org/licenses/by/2.0',
    });
  });

  it('rechaza imágenes que no sirve Wikimedia o archivos inexistentes', () => {
    const ajena = {
      query: {
        pages: [
          {
            imageinfo: [
              {
                thumburl: 'https://evil.example/x.jpg',
                descriptionurl: 'https://commons.wikimedia.org/wiki/File:X',
              },
            ],
          },
        ],
      },
    };
    expect(interpretarImagen(ajena)).toBeNull();
    expect(
      interpretarImagen({ query: { pages: [{ missing: true }] } }),
    ).toBeNull();
  });
});
