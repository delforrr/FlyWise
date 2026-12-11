import { defineConfig } from "vitest/config";

// La suite se divide en dos proyectos: las pruebas de unidad (happy-dom, con stubs de Nuxt)
// y las que necesitan un contexto Nuxt real (`useAsyncData`, SSR, `#imports`), en test/nuxt.
export default defineConfig({
  test: {
    projects: ["./vitest.config.unit.ts", "./vitest.config.nuxt.ts"],
  },
});
