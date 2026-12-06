import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { FiltroPuntualidadDto } from './consulta-mapa.dto.js';

const errores = async (consulta: object) =>
  (await validate(plainToInstance(FiltroPuntualidadDto, consulta))).map(
    ({ property }) => property,
  );

describe('FiltroPuntualidadDto', () => {
  it.each([
    {},
    { periodo: '2026-08' },
    { periodo: '' },
    { fecha: '2027-03-15' },
  ])('acepta %j', async (consulta) =>
    expect(await errores(consulta)).toEqual([]),
  );

  it('trata la fecha vacía como ausente, aun junto a un período', async () => {
    expect(await errores({ fecha: '', periodo: '2026-08' })).toEqual([]);
  });

  it.each(['2026-02-30', '2026-3-5', 'ayer', '2026-03'])(
    'rechaza la fecha inexistente o mal formada %p',
    async (fecha) => expect(await errores({ fecha })).toEqual(['fecha']),
  );

  it('rechaza fecha y período a la vez', async () => {
    expect(await errores({ fecha: '2027-03-15', periodo: '2026-03' })).toEqual([
      'fecha',
    ]);
  });

  it.each(['0', '35', '100', ''])(
    'acepta riesgoMaximo %p',
    async (riesgoMaximo) => {
      expect(await errores({ riesgoMaximo })).toEqual([]);
    },
  );

  it.each(['-1', '101', '12.5', 'alto'])(
    'rechaza riesgoMaximo %p',
    async (riesgoMaximo) =>
      expect(await errores({ riesgoMaximo })).toEqual(['riesgoMaximo']),
  );

  it('convierte riesgoMaximo a número', () => {
    expect(
      plainToInstance(FiltroPuntualidadDto, { riesgoMaximo: '40' })
        .riesgoMaximo,
    ).toBe(40);
  });
});
