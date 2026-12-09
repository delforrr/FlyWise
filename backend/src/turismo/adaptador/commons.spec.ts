import { fixtureTurismo } from '../../../test/helpers/fixtures-turismo.js';
import {
  interpretarImagen,
  interpretarImagenes,
  urlInformacionImagen,
  urlInformacionImagenes,
} from './commons.js';

describe('Commons', () => {
  it('pide la miniatura y la atribución del archivo', () => {
    const url = new URL(urlInformacionImagen('Buenos Aires banner.jpg'));
    expect(url.searchParams.get('titles')).toBe('File:Buenos Aires banner.jpg');
    expect(url.searchParams.get('iiprop')).toBe('url|extmetadata');
    expect(url.searchParams.get('iiurlwidth')).toBe('1920');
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

  it('pide varios archivos en un solo pedido, con tamaño y tipo', () => {
    const url = new URL(urlInformacionImagenes(['A.jpg', 'B c.png'], 1280));
    expect(url.searchParams.get('titles')).toBe('File:A.jpg|File:B c.png');
    expect(url.searchParams.get('iiprop')).toBe('url|size|mime|extmetadata');
    expect(url.searchParams.get('iiurlwidth')).toBe('1280');
  });

  it('en lote solo acepta fotos grandes y no panorámicas, por título normalizado', () => {
    const pagina = (titulo: string, info: Record<string, unknown>) => ({
      title: `File:${titulo}`,
      imageinfo: [
        {
          thumburl: `https://upload.wikimedia.org/x/${titulo}`,
          descriptionurl: `https://commons.wikimedia.org/wiki/File:${titulo}`,
          mime: 'image/jpeg',
          width: 3000,
          height: 2000,
          ...info,
        },
      ],
    });
    const fotos = interpretarImagenes({
      query: {
        pages: [
          pagina('Buena.jpg', {}),
          pagina('Mapa.svg', { mime: 'image/svg+xml' }),
          pagina('Chica.jpg', { width: 400, height: 300 }),
          pagina('Banner.jpg', { width: 2100, height: 300 }),
          { title: 'File:Falta.jpg', missing: true },
        ],
      },
    });
    expect(Object.keys(fotos)).toEqual(['Buena.jpg']);
    expect(fotos['Buena.jpg'].pagina).toBe(
      'https://commons.wikimedia.org/wiki/File:Buena.jpg',
    );
  });
});
