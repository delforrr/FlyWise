import { describe, expect, it } from 'vitest';
import { effectScope } from 'vue';
import { useSolicitudVigente } from '../../app/shared/composables/useSolicitudVigente';

describe('useSolicitudVigente', () => {
  it('una lectura nueva aborta la anterior y queda vigente', () => {
    const lectura = useSolicitudVigente();
    const primera = lectura.iniciar();
    const segunda = lectura.iniciar();
    expect(primera.aborted).toBe(true);
    expect(segunda.aborted).toBe(false);
  });

  it('cancelar aborta la vigente', () => {
    const lectura = useSolicitudVigente();
    const signal = lectura.iniciar();
    lectura.cancelar();
    expect(signal.aborted).toBe(true);
  });

  it('se cancela al cerrar el scope que la creó', () => {
    const scope = effectScope();
    const signal = scope.run(() => useSolicitudVigente().iniciar())!;
    scope.stop();
    expect(signal.aborted).toBe(true);
  });
});
