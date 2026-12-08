import { nextTick } from 'vue';
import { describe, expect, it } from 'vitest';
import { useConfiguracionServicio } from '~/shared/composables/useConfiguracionServicio';
import { BTS, OAG } from '~/features/etl/utils/proveedoresServicio';
import { ANAC, EUROCONTROL } from '~/shared/utils/proveedoresIndicadores';
import type { ValorServicio } from '~/shared/types/configuracionServicio';

const valorAnac = (cambios: Partial<ValorServicio> = {}): ValorServicio => ({
  proveedor: 'ANAC', nombre: 'ANAC mensual', parametros: { fichaUrl: 'https://anac.test/ficha' },
  expresionCron: '0 4 1 * *', zonaHoraria: 'UTC', pausado: false, ...cambios,
});

describe('useConfiguracionServicio', () => {
  it('exige al menos un proveedor', () => {
    expect(() => useConfiguracionServicio([], null)).toThrow('al menos un proveedor');
  });

  it('ofrece identidad, parámetros y planificación cuando el proveedor tiene parámetros', () => {
    const { pasos } = useConfiguracionServicio([OAG], null);
    expect(pasos.value.map((p) => p.label)).toEqual(['Identidad', 'Tramos', 'Planificación']);
  });

  it('omite el paso de parámetros cuando el proveedor no tiene parámetros editables', () => {
    const { pasos, seccionActual, siguiente } = useConfiguracionServicio([EUROCONTROL], valorAnac({ proveedor: 'EUROCONTROL', parametros: {} }));
    expect(pasos.value.map((p) => p.label)).toEqual(['Identidad', 'Planificación']);
    siguiente();
    expect(seccionActual.value).toBe('programacion');
  });

  it('crea pausado, con zona UTC y los parámetros iniciales del primer proveedor', () => {
    const { form } = useConfiguracionServicio([OAG, BTS], null);
    expect(form).toMatchObject({ proveedor: 'OAG', nombre: '', expresionCron: '', zonaHoraria: 'UTC', pausado: true });
    expect(form.parametros).toEqual({ periodo: '', tramos: [{ id: 0 }] });
  });

  it('no avanza de la identidad sin nombre y muestra el error recién después de intentarlo', () => {
    const { errores, pasoActual, siguiente, form } = useConfiguracionServicio([BTS], null);
    expect(errores.value.nombre).toBe('');
    siguiente();
    expect(pasoActual.value).toBe(1);
    expect(errores.value.nombre).toBe('El nombre es obligatorio.');
    form.nombre = '  BTS mensual ';
    siguiente();
    expect(pasoActual.value).toBe(2);
  });

  it('valida los parámetros del proveedor antes de pasar a la planificación', () => {
    const { errores, pasoActual, siguiente, form } = useConfiguracionServicio([ANAC], valorAnac({ parametros: { fichaUrl: ' ' } }));
    siguiente();
    expect(pasoActual.value).toBe(2);
    siguiente();
    expect(pasoActual.value).toBe(2);
    expect(errores.value.parametros).toEqual({ fichaUrl: 'Este dato es obligatorio.' });
    form.parametros = { fichaUrl: 'https://anac.test/ficha' };
    siguiente();
    expect(pasoActual.value).toBe(3);
  });

  it('valida los tramos OAG: origen y destino distintos en cada uno', () => {
    expect(OAG.validar({ periodo: '2026-10', tramos: [{ id: 0, origenId: 'a', destinoId: 'a' }] }))
      .toEqual({ tramos: 'Cada tramo necesita un origen y un destino distintos.' });
    expect(OAG.validar({ periodo: '', tramos: [{ id: 0, origenId: 'a', destinoId: 'b' }] }))
      .toEqual({ periodo: 'Este dato es obligatorio.' });
    expect(OAG.validar({ periodo: '2026-10', tramos: [{ id: 0, origenId: 'a', destinoId: 'b' }] })).toEqual({});
  });

  it('exige una programación de cinco campos solo si el proveedor no admite "manual"', () => {
    const mensual = useConfiguracionServicio([ANAC], valorAnac({ expresionCron: '' }));
    mensual.irAPaso(3);
    mensual.siguiente();
    expect(mensual.errores.value.cron).toBe('Indicá una programación válida de cinco campos.');
    expect(mensual.valorParaGuardar()).toBeNull();

    const libre = useConfiguracionServicio([BTS], { ...valorAnac({ proveedor: 'BTS', expresionCron: '' }), parametros: { periodo: '2026-10' } });
    expect(libre.valorParaGuardar()).toMatchObject({ expresionCron: '' });
  });

  it('no deja saltar a un paso posterior con uno anterior inválido', () => {
    const { irAPaso, pasoActual, errores } = useConfiguracionServicio([BTS], null);
    irAPaso(3);
    expect(pasoActual.value).toBe(1);
    expect(errores.value.nombre).toBe('El nombre es obligatorio.');
  });

  it('al guardar con un paso inválido muestra ese paso y no entrega valor', () => {
    const { valorParaGuardar, pasoActual } = useConfiguracionServicio([ANAC], valorAnac({ parametros: { fichaUrl: '' } }));
    expect(valorParaGuardar()).toBeNull();
    expect(pasoActual.value).toBe(2);
  });

  it('entrega el valor con el nombre recortado y parámetros copiados', () => {
    const inicial = valorAnac({ nombre: '  ANAC  ' });
    const { valorParaGuardar } = useConfiguracionServicio([ANAC], inicial);
    const valor = valorParaGuardar()!;
    expect(valor).toMatchObject({ nombre: 'ANAC', proveedor: 'ANAC', expresionCron: '0 4 1 * *', pausado: false });
    expect(valor.parametros).toEqual(inicial.parametros);
    expect(valor.parametros).not.toBe(inicial.parametros);
  });

  it('al cambiar de proveedor reinicia los parámetros y sus errores', async () => {
    const { form, pasos, errores, siguiente } = useConfiguracionServicio([OAG, BTS], null);
    form.nombre = 'Servicio';
    siguiente();
    siguiente();
    expect(errores.value.parametros).toHaveProperty('periodo');
    form.parametros = { periodo: '2026-10', tramos: [] };
    form.proveedor = 'BTS';
    await nextTick();
    expect(form.parametros).toEqual({ periodo: '' });
    expect(errores.value.parametros).toEqual({});
    expect(pasos.value.map((p) => p.label)).toEqual(['Identidad', 'Período', 'Planificación']);
  });
});
