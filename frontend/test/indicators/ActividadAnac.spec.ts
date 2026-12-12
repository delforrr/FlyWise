import { describe, expect, it, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { carga, estadoFuente, stubsPanel } from "../fixtures/fuente";
import ActividadAnac from "../../app/features/indicators/components/ActividadAnac.vue";

const request = vi.hoisted(() => vi.fn());
vi.mock("../../app/shared/composables/useBackendRequest", () => ({
  useBackendRequest: () => request,
}));


describe("Actividad ANAC", () => {
  it("muestra procedencia, calidad y movimientos y permite cambiar el mes", async () => {
    request.mockImplementation(
      (path: string, options?: { query?: { intento?: number } }) => {
        if (path.endsWith("/estado")) return Promise.resolve(estadoFuente({ ultimoPeriodo: "2026-08" }));
        if (path.endsWith("/opciones"))
          return Promise.resolve({ meses: ["2026-08", "2026-07"], clasificaciones: ["Doméstico"], calidades: ["PROVISORIO"] });
        if (path.endsWith("/ejecuciones")) return Promise.resolve([carga({ id: "recuperada", intento: 2 })]);
        if (path.endsWith("/muestras"))
          return Promise.resolve(
            options?.query?.intento === 1
              ? [
                  {
                    numeroFila: 7,
                    motivo: "Hora UTC inválida",
                  },
                ]
              : [],
          );
        if (path.endsWith("/correspondencias"))
          return Promise.resolve({ datos: [], total: 0, pagina: 1, limite: 20 });
        if (path.endsWith("/configuracion"))
          return Promise.resolve({
            fichaUrl:
              "https://datos.transporte.gob.ar/dataset/anac/archivo/recurso",
            expresionCron: "0 5 20 * *",
            zonaHoraria: "UTC",
            nombre: "ANAC: actividad aeroportuaria",
            pausado: true,
          });
        if (path.endsWith("/actividad-anac"))
          return Promise.resolve({
            datos: [
              {
                numeroFila: 1,
                fechaUtc: "2026-08-01 00:01",
                movimiento: "DESPEGUE",
                aeropuerto: "AER",
                origen: "AER",
                destino: "CBA",
                operador: "Operador ANAC",
                clasificacion: "Doméstico",
                calidad: "PROVISORIO",
              },
            ],
            total: 1,
            resumen: [
              {
                clasificacion: "Doméstico",
                movimientos: 2,
                despegues: 1,
                aterrizajes: 1,
              },
            ],
            cobertura: {
              estado: "publicada",
              revisionId: "revision",
              actualizadoEn: "2026-11-08",
              filasProcesadas: 2,
              uri: "https://datos.transporte.gob.ar/datos.csv",
            },
            fuente: "Fuente: ANAC, licencia CC BY 4.0.",
          });
        return Promise.resolve([]);
      },
    );
    const wrapper = mount(ActividadAnac, {
      global: {
        stubs: {
          ...stubsPanel,
          UFormField: { template: "<div><slot /></div>" },
          UCollapsible: { template: '<div><slot /><slot name="content" /></div>' },
          USelect: {
            props: ["modelValue", "items"],
            emits: ["update:modelValue"],
            template: '<select :value="modelValue" @change="$emit(\'update:modelValue\', isNaN($event.target.value) ? $event.target.value : Number($event.target.value))"><option v-for="item in items" :value="item.value ?? item">{{ item.label ?? item }}</option></select>',
          },
          UCheckbox: true,
          USwitch: true,
          UButton: { template: "<button><slot/></button>" },
          UInput: {
            props: ["modelValue"],
            emits: ["update:modelValue"],
            template:
              '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
          },
          USelectMenu: true,
          UEmpty: { props: ["title"], template: "<p>{{ title }}</p>" },
          UPagination: true,
          // UTable reducido a celdas: valor del accessor o slot de la columna.
          UTable: {
            props: ["data", "columns"],
            template: '<table><tr v-for="fila in data"><td v-for="columna in columns"><slot :name="`${columna.id ?? columna.accessorKey}-cell`" :row="{ original: fila }">{{ columna.cell ? columna.cell({ row: { original: fila } }) : fila[columna.accessorKey] }}</slot></td></tr></table>',
          },
        },
      },
    });
    await flushPromises();
    expect(wrapper.text()).toContain("Fuente: ANAC, licencia CC BY 4.0.");
    expect(wrapper.text()).toContain("PROVISORIO");
    expect(wrapper.text()).not.toContain("PAX");
    await wrapper.get('select[aria-label="Mes publicado"]').setValue("2026-07");
    await wrapper
      .get('form[aria-label="Consultar actividad"]')
      .trigger("submit");
    await flushPromises();
    expect(request).toHaveBeenCalledWith(
      "/administracion/actividad-anac",
      expect.objectContaining({
        query: expect.objectContaining({ periodo: "2026-07" }),
      }),
    );
    await wrapper
      .findAll("button")
      .find((button) => button.text() === "Ver descartes")!
      .trigger("click");
    await flushPromises();
    await wrapper
      .get('select[aria-label="Intento de descartes"]')
      .setValue("1");
    await flushPromises();
    expect(wrapper.text()).toContain("Fila 7: Hora UTC inválida");
    wrapper.unmount();
  });

  it("abre el asistente de configuración con la ficha y programación vigentes y guarda con zona y nombre", async () => {
    const guardada = {
      fichaUrl: "https://datos.transporte.gob.ar/dataset/anac/archivo/nueva",
      expresionCron: "0 5 20 * *",
      zonaHoraria: "America/Argentina/Buenos_Aires",
      nombre: "ANAC mensual",
      pausado: false,
    };
    request.mockImplementation((path: string, options?: { method?: string }) => {
      if (path.endsWith("/configuracion"))
        return Promise.resolve(options?.method === "PATCH" ? guardada : {
          fichaUrl: "https://datos.transporte.gob.ar/dataset/anac/archivo/recurso",
          expresionCron: "0 5 20 * *", zonaHoraria: "UTC", nombre: "ANAC: actividad aeroportuaria", pausado: true,
        });
      if (path.endsWith("/estado")) return Promise.resolve(estadoFuente());
      if (path.endsWith("/opciones")) return Promise.resolve({ meses: [], clasificaciones: [], calidades: [] });
      if (path.endsWith("/correspondencias")) return Promise.resolve({ datos: [], total: 0, pagina: 1, limite: 20 });
      if (path.endsWith("/actividad-anac")) return Promise.resolve({ datos: [], total: 0, resumen: [], cobertura: null, fuente: "" });
      return Promise.resolve([]);
    });
    const guardar = vi.fn();
    const wrapper = mount(ActividadAnac, {
      global: {
        stubs: {
          ...stubsPanel,
          UFormField: { template: "<div><slot /></div>" },
          UCollapsible: { template: '<div><slot /><slot name="content" /></div>' },
          UButton: { template: "<button><slot/></button>" },
          UInput: true, USelect: true, UCheckbox: true, UEmpty: true, UPagination: true, UTable: true,
          ConfiguracionServicioModal: {
            props: ["proveedores", "servicio", "guardar"],
            setup: (props: { guardar: (valor: unknown) => Promise<void> }) => { guardar.mockImplementation(props.guardar); },
            template: "<aside>Asistente {{ proveedores[0].id }}: {{ servicio.nombre }}</aside>",
          },
        },
      },
    });
    expect(wrapper.find("aside").exists()).toBe(false);
    await flushPromises();
    await wrapper.findAll("button").find((b) => b.text() === "Editar configuración")!.trigger("click");
    expect(wrapper.get("aside").text()).toBe("Asistente ANAC: ANAC: actividad aeroportuaria");
    await guardar({
      proveedor: "ANAC", nombre: "ANAC mensual", parametros: { fichaUrl: " " + guardada.fichaUrl + " " },
      expresionCron: guardada.expresionCron, zonaHoraria: guardada.zonaHoraria, pausado: false,
    });
    expect(request).toHaveBeenCalledWith("/administracion/actividad-anac/configuracion", { method: "PATCH", body: guardada });
    wrapper.unmount();
  });
});
