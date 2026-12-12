import type { CargaFuente, EstadoFuente } from '../../app/shared/types/fuente';

export const carga = (cambios: Partial<CargaFuente> = {}): CargaFuente => ({
  id: 'e1', estado: 'completed', periodo: '2026-08', alcance: null, intento: 1, filasProcesadas: 2,
  filasDescartadas: 0, tasaExitoPercent: 100, progresoPercent: null, causa: null, mensajeError: null, iniciadoEn: null,
  finalizadoEn: null, reintentable: false, vigente: true, ...cambios,
});

export const estadoFuente = (cambios: Partial<EstadoFuente> = {}): EstadoFuente => ({
  credencial: null, pausado: false, parcial: false, esperaCuotaMs: null, ultimaCarga: null, ultimoPeriodo: null, ...cambios,
});

/** Pestañas y menús aplanados: todo su contenido queda visible y accionable. */
export const stubsPanel = {
  UTabs: { template: '<div><slot name="datos" /><slot name="cargas" /><slot name="vinculaciones" /><slot name="configuracion" /></div>' },
  UDropdownMenu: {
    props: ['items'],
    template: '<div><slot /><button v-for="item in items" type="button" :data-menu="item.label" @click="item.onSelect()">{{ item.label }}</button></div>',
  },
  UBadge: { props: ['label'], template: '<span>{{ label }}</span>' },
  UCollapsible: { template: '<div><slot /><slot name="content" /></div>' },
  UAlert: { props: ['title', 'description'], template: '<div role="note">{{ title }} {{ description }}<slot name="actions" /></div>' },
};
