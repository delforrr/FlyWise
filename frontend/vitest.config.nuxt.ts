import { defineVitestProject } from "@nuxt/test-utils/config";

// Pruebas que necesitan el contexto real de Nuxt: `useAsyncData`, payload de SSR y los
// autoimports de `#imports`. El resto de la suite sigue en happy-dom con stubs.
export default defineVitestProject({
  test: {
    name: "nuxt",
    environment: "nuxt",
    include: ["test/nuxt/**/*.spec.ts"],
    // El entorno Nuxt se construye antes de la primera prueba; en una suite completa puede
    // tardar más que el límite por defecto (10s) y el hook de arranque expira.
    hookTimeout: 60_000,
    environmentOptions: {
      nuxt: {
        domEnvironment: "happy-dom",
        mock: { intersectionObserver: false },
      },
    },
  },
});
