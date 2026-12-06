import { describe, expect, it, vi } from "vitest";

type Patron = (contexto: { request: { mode: string }; url: URL }) => boolean;

/** Lee el patrón de navegación tal como lo recibe Workbox, sin levantar Nuxt. */
async function patronNavegacion(): Promise<Patron> {
  vi.stubGlobal("defineNuxtConfig", (config: unknown) => config);
  const { default: config } = await import("../../nuxt.config");
  vi.unstubAllGlobals();
  const [regla] = (config as { pwa: { generateSW: { runtimeCaching: { urlPattern: Patron }[] } } }).pwa.generateSW
    .runtimeCaching;
  // Workbox copia el texto de la función al service worker: se evalúa igual, sin el cierre del módulo.
  return new Function(`return (${regla!.urlPattern.toString()})`)() as Patron;
}

const navegar = (ruta: string) => ({ request: { mode: "navigate" }, url: new URL(ruta, "https://flywise.test") });

describe("caché de navegación de la PWA", () => {
  it("guarda las páginas públicas", async () => {
    const patron = await patronNavegacion();
    for (const ruta of ["/", "/explorar", "/destinos-viejos", "/administracion-publica"])
      expect(patron(navegar(ruta)), ruta).toBe(true);
  });

  it("no guarda la API, el panel de administración, el login ni los destinos", async () => {
    const patron = await patronNavegacion();
    for (const ruta of ["/api/rutas", "/admin", "/admin/usuarios", "/login", "/login?redirect=/admin", "/destinos", "/destinos/EZE"])
      expect(patron(navegar(ruta)), ruta).toBe(false);
  });

  it("ignora lo que no es una navegación", async () => {
    const patron = await patronNavegacion();
    expect(patron({ request: { mode: "cors" }, url: new URL("https://flywise.test/") })).toBe(false);
  });
});
