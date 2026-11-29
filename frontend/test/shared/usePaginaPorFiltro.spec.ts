import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import { usePaginaPorFiltro } from '../../app/shared/composables/usePaginaPorFiltro';

describe('usePaginaPorFiltro', () => {
  it('recuerda la página elegida mientras el filtro no cambia', () => {
    const tipo = ref('aeropuertos');
    const pagina = usePaginaPorFiltro(() => tipo.value);
    pagina.value = 3;
    expect(pagina.value).toBe(3);
  });

  it('vuelve a la primera página con un filtro nuevo y conserva la elección posterior', () => {
    const filtro = ref({ busqueda: '', rol: 'all' });
    const pagina = usePaginaPorFiltro(() => filtro.value);
    pagina.value = 2;
    filtro.value = { busqueda: 'ana', rol: 'all' };
    expect(pagina.value).toBe(1);
    pagina.value = 4;
    expect(pagina.value).toBe(4);
  });

  it('se acota al total de páginas', () => {
    const paginas = ref(5);
    const pagina = usePaginaPorFiltro(() => '', () => paginas.value);
    pagina.value = 5;
    paginas.value = 2;
    expect(pagina.value).toBe(2);
  });
});
