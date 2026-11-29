import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import ShortcutsModal from '../../app/shared/components/command/ShortcutsModal.vue';
import { crearGruposPaleta, type AccionesPaleta } from '../../app/shared/utils/gruposPaleta';
import { ATAJOS_MAPA } from '../../app/shared/utils/atajos';

const UKbd = { template: '<kbd><slot /></kbd>' };

function montar() {
  const shortcuts = vi.fn();
  vi.stubGlobal('defineShortcuts', shortcuts);
  const wrapper = mount(ShortcutsModal, { global: { stubs: {
    UModal: { template: '<div><slot name="title"/><slot name="body"/><slot name="footer"/></div>' },
    UIcon: true, UButton: { template: '<button><slot /></button>' }, UKbd,
  } } });
  return { wrapper, shortcuts };
}

describe('ShortcutsModal', () => {
  it('lista los atajos de mapa y de sistema con sus teclas', () => {
    const { wrapper } = montar();
    const teclas = wrapper.findAll('kbd').map(kbd => kbd.text());
    expect(teclas).toEqual(expect.arrayContaining(['M', 'N', 'F', 'Esc', '⌘', 'K', 'Ctrl', '?']));
    expect(wrapper.text()).toContain('Orientar rumbo al Norte');
    expect(wrapper.text()).toContain('Command Palette');
  });

  it('alterna el manual con la tecla ?', () => {
    const { shortcuts } = montar();
    const mapa = shortcuts.mock.calls[0]![0] as Record<string, () => void>;
    expect(Object.keys(mapa)).toEqual(['?']);
  });

  it('la paleta muestra las mismas teclas de cámara que el manual', () => {
    const acciones = new Proxy({}, { get: () => vi.fn() }) as AccionesPaleta;
    const kbds = crearGruposPaleta(acciones).flatMap(grupo => grupo.items).flatMap(item => item.kbds ?? []);
    for (const atajo of Object.values(ATAJOS_MAPA)) expect(kbds).toContain(atajo.tecla);
  });
});
