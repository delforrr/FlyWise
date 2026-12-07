import { beforeEach, describe, expect, it, vi } from 'vitest';
import { shallowMount } from '@vue/test-utils';
import { nextTick, ref } from 'vue';
import AdminLayout from '~/layouts/admin.vue';
import type { Usuario } from '~/features/auth/types/sesion';

type Enlace = { label: string; to?: string; children?: Enlace[] };

describe('Identidad en la cabecera administrativa', () => {
  const user = ref<Usuario | null>(null);

  beforeEach(() => {
    user.value = null;
    vi.stubGlobal('useAuth', () => ({ user, logout: vi.fn() }));
    vi.stubGlobal('useRoute', () => ({ path: '/admin' }));
  });

  function mountLayout() {
    return shallowMount(AdminLayout, {
      global: {
        mocks: { $route: { path: '/admin' } },
        stubs: {
          NuxtLink: true, USeparator: true, UBadge: true,
          UButton: true, ThemeToggle: true, UDrawer: true, UNavigationMenu: true,
          UAvatar: { props: ['alt'], template: '<span role="img" :aria-label="alt" />' },
        },
      },
    });
  }

  it('muestra el identificador del usuario y actualiza el avatar al restaurar la sesión', async () => {
    const wrapper = mountLayout();
    expect(wrapper.find('[role="img"]').exists()).toBe(false);

    user.value = { id: '1', correo: 'maria.perez@flywise.aero', rol: 'ADMIN' };
    await nextTick();

    expect(wrapper.text()).toContain('maria.perez');
    expect(wrapper.get('[role="img"]').attributes('aria-label')).toBe('maria.perez');
    expect(wrapper.text()).not.toContain('Operador ETL');

    user.value = null;
    await nextTick();
    expect(wrapper.find('[role="img"]').exists()).toBe(false);
  });

  it.each([
    ['ADMIN', ['Resumen', 'Fuentes de datos', 'Indicadores', 'Aeropuertos', 'Aerolíneas', 'Países', 'Rutas y ofertas', 'Vuelos', 'Estado del sistema', 'Usuarios']],
    ['OPERATOR', ['Aeropuertos', 'Aerolíneas', 'Países', 'Rutas y ofertas', 'Vuelos']],
  ] as const)('muestra a %s solo las secciones que puede usar', async (rol, esperadas) => {
    user.value = { id: '1', correo: 'cuenta@flywise.aero', rol };
    const wrapper = shallowMount(AdminLayout, {
      global: {
        stubs: {
          NuxtLink: true, USeparator: true, UButton: true, ThemeToggle: true, UAvatar: true,
          UDrawer: { template: '<div><slot /><slot name="body" /></div>' },
          UNavigationMenu: {
            props: ['items'],
            computed: { enlaces() { return (this as unknown as { items: Enlace[] }).items.flat().flatMap((i: Enlace) => i.children ?? [i]).filter((i: Enlace) => i.to); } },
            template: '<nav><a v-for="i in enlaces" :key="i.to">{{ i.label }}</a></nav>',
          },
        },
      },
    });
    await nextTick();
    const etiquetas = [...new Set(wrapper.findAll('nav a').map(a => a.text()))];
    expect(etiquetas).toEqual(esperadas);
  });
});
