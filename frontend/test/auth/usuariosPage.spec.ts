import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, defineComponent, h, ref } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import type { Usuario } from '../../app/features/auth/types/sesion';

// Caracteriza la página de usuarios a través de lo que ve y hace un ADMIN; el CRUD real vive en useUsers.
const users = ref<Usuario[]>([]);
const currentUser = ref<Usuario | null>(null);
const search = ref('');
const rol = ref('all');
const loading = ref(false);
const error = ref('');
const save = vi.fn();
const remove = vi.fn();
const load = vi.fn();
vi.mock('../../app/features/auth/composables/useUsers', () => ({
  useUsers: () => ({
    usuarios: users, currentUser, loading, saving: ref(false), error, search, rol,
    filteredUsers: computed(() => users.value.filter(user => user.correo.includes(search.value) && (rol.value === 'all' || user.rol === rol.value))),
    load, save, remove,
  }),
}));

const cuenta = (n: number, rolCuenta: Usuario['rol'] = 'OPERATOR'): Usuario => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  correo: `user${String(n).padStart(2, '0')}@flywise.com`,
  rol: rolCuenta,
  creadoEn: '2026-10-01T12:00:00.000Z',
});

const Button = defineComponent({
  inheritAttrs: false,
  props: { disabled: Boolean, loading: Boolean },
  emits: ['click'],
  setup(props, { attrs, slots, emit }) {
    return () => h('button', { 'aria-label': attrs['aria-label'], disabled: props.disabled, onClick: () => emit('click') }, slots.default?.());
  },
});
const Modal = defineComponent({
  props: { open: Boolean, title: String },
  setup(props, { slots }) {
    return () => props.open ? h('div', { role: 'dialog', 'aria-label': props.title }, [slots.body?.(), slots.footer?.()]) : null;
  },
});
const Empty = defineComponent({
  props: { title: String, actions: Array },
  setup(props) {
    return () => h('div', { 'data-empty': '' }, [props.title, ...((props.actions ?? []) as { label: string; onClick: () => void }[]).map(action => h('button', { onClick: action.onClick }, action.label))]);
  },
});
// UTable y UPagination reducidos a lo que la página les pide: celdas por columna y cambio de página.
const Table = defineComponent({
  props: { data: Array, columns: Array },
  setup(props, { slots }) {
    return () => h('table', (props.data as object[]).map(fila => h('tr', (props.columns as { id: string }[]).map(columna => h('td', slots[`${columna.id}-cell`]?.({ row: { original: fila } }))))));
  },
});
const Pagination = defineComponent({
  props: { page: Number, total: Number, itemsPerPage: Number },
  emits: ['update:page'],
  setup(props, { emit }) {
    return () => h('nav', [
      h('button', { 'aria-label': 'Página anterior', onClick: () => emit('update:page', props.page! - 1) }),
      h('button', { 'aria-label': 'Página siguiente', onClick: () => emit('update:page', props.page! + 1) }),
    ]);
  },
});
const UserFormModal = defineComponent({ name: 'UserFormModal', props: ['open', 'user'], setup: () => () => null });

async function montar() {
  vi.stubGlobal('definePageMeta', vi.fn());
  vi.stubGlobal('useSeoMeta', vi.fn());
  const { default: Usuarios } = await import('../../app/pages/admin/usuarios.vue');
  const wrapper = mount(Usuarios, { global: { stubs: {
    UButton: Button, UModal: Modal, UEmpty: Empty, UserFormModal, UTable: Table, UPagination: Pagination,
    UCard: { template: '<div><slot name="header" /><slot /><slot name="footer" /></div>' },
    UInput: true, USelect: true, UIcon: true, UAlert: { props: ['description'], template: '<div role="alert">{{ description }}<slot name="actions" /></div>' },
  } } });
  await flushPromises();
  return wrapper;
}

const boton = (wrapper: Awaited<ReturnType<typeof montar>>, texto: string) =>
  wrapper.findAll('button').find(button => button.text() === texto || button.attributes('aria-label') === texto)!;

beforeEach(() => {
  vi.clearAllMocks();
  users.value = Array.from({ length: 12 }, (_, i) => cuenta(i + 1, i === 0 ? 'ADMIN' : 'OPERATOR'));
  currentUser.value = users.value[0]!;
  search.value = '';
  rol.value = 'all';
  loading.value = false;
  error.value = '';
});

describe('página de usuarios', () => {
  it('carga al montar y pagina de a 10 cuentas', async () => {
    const wrapper = await montar();
    expect(load).toHaveBeenCalledTimes(1);
    expect(wrapper.text()).toContain('12 cuentas');
    expect(wrapper.text()).toContain('user10@flywise.com');
    expect(wrapper.text()).not.toContain('user11@flywise.com');
    expect(wrapper.text()).toMatch(/1–10\s+de 12 usuarios/);
    await boton(wrapper, 'Página siguiente').trigger('click');
    expect(wrapper.text()).toContain('user11@flywise.com');
    expect(wrapper.text()).not.toContain('user01@flywise.com');
    expect(wrapper.text()).toMatch(/11–12\s+de 12 usuarios/);
  });

  it('vuelve a la primera página al filtrar y ofrece limpiar filtros sin coincidencias', async () => {
    const wrapper = await montar();
    await boton(wrapper, 'Página siguiente').trigger('click');
    search.value = 'user0';
    await flushPromises();
    expect(wrapper.text()).toContain('user01@flywise.com');
    search.value = 'nadie';
    await flushPromises();
    expect(wrapper.text()).toContain('Sin coincidencias');
    await boton(wrapper, 'Limpiar filtros').trigger('click');
    expect(search.value).toBe('');
    expect(rol.value).toBe('all');
  });

  it('muestra el rol, marca la cuenta propia y no permite eliminarla', async () => {
    const wrapper = await montar();
    expect(wrapper.text()).toContain('Tu cuenta');
    expect(wrapper.text()).toContain('Administrador');
    expect(boton(wrapper, 'Eliminar user01@flywise.com').attributes()).toHaveProperty('disabled');
    expect(boton(wrapper, 'Eliminar user02@flywise.com').attributes()).not.toHaveProperty('disabled');
  });

  it('abre el formulario para crear y para editar', async () => {
    const wrapper = await montar();
    const form = wrapper.findComponent(UserFormModal);
    await boton(wrapper, 'Crear usuario').trigger('click');
    expect(form.props()).toMatchObject({ open: true, user: null });
    await boton(wrapper, 'Editar user02@flywise.com').trigger('click');
    expect(form.props()).toMatchObject({ open: true, user: users.value[1] });
  });

  it('guarda desde el formulario y avisa el resultado', async () => {
    save.mockResolvedValue(true);
    const wrapper = await montar();
    await boton(wrapper, 'Crear usuario').trigger('click');
    wrapper.findComponent(UserFormModal).vm.$emit('save', { correo: 'nuevo@flywise.com', password: 'password123', rol: 'OPERATOR' });
    await flushPromises();
    expect(save).toHaveBeenCalledWith({ correo: 'nuevo@flywise.com', password: 'password123', rol: 'OPERATOR' }, undefined);
    expect(wrapper.text()).toContain('Usuario creado.');
    expect(wrapper.findComponent(UserFormModal).props('open')).toBe(false);
  });

  it('confirma la eliminación y muestra el error si falla', async () => {
    remove.mockRejectedValueOnce(new Error('La cuenta ya no existe. Actualizá el listado.')).mockResolvedValueOnce(true);
    const wrapper = await montar();
    await boton(wrapper, 'Eliminar user02@flywise.com').trigger('click');
    const dialog = wrapper.get('[role=dialog][aria-label="Eliminar usuario"]');
    expect(dialog.text()).toContain('user02@flywise.com');
    await boton(wrapper, 'Eliminar usuario').trigger('click');
    await flushPromises();
    expect(wrapper.get('[role=alert]').text()).toContain('La cuenta ya no existe');
    await boton(wrapper, 'Eliminar usuario').trigger('click');
    await flushPromises();
    expect(remove).toHaveBeenLastCalledWith(users.value[1]);
    expect(wrapper.find('[role=dialog]').exists()).toBe(false);
    expect(wrapper.text()).toContain('Usuario eliminado.');
  });

  it('ofrece reintentar cuando la carga falla', async () => {
    error.value = 'No pudimos cargar los usuarios.';
    const wrapper = await montar();
    expect(wrapper.get('[role=alert]').text()).toContain('No pudimos cargar los usuarios.');
    await boton(wrapper, 'Reintentar').trigger('click');
    expect(load).toHaveBeenCalledTimes(2);
    expect(boton(wrapper, 'Crear usuario').attributes()).toHaveProperty('disabled');
  });
});
