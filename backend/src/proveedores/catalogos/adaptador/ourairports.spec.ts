import { FilaExcluida, FilaInvalida } from './catalogo.js';
import { readOurAirportsRow } from './ourairports.js';

const leer = (type: string) => () =>
  readOurAirportsRow('aeropuertos', { type });

describe('tipos de instalación de OurAirports', () => {
  it.each(['heliport', 'closed', 'seaplane_base', 'balloonport'])(
    '%s se excluye a propósito',
    (type) => expect(leer(type)).toThrow(FilaExcluida),
  );

  it('un tipo desconocido es un error y no una exclusión', () => {
    expect(leer('spaceport')).toThrow(FilaInvalida);
    expect(leer('spaceport')).not.toThrow(FilaExcluida);
  });
});
