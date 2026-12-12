import { describe, expect, it, vi } from "vitest";

type Patron = (contexto: { request: { mode: string }; url: URL }) => boolean;

/** Lee el patrón de navegación tal como lo recibe Workbox, sin levantar Nuxt. */
type Regla = { urlPattern: Patron; handler: string; options: { precacheFallback?: { fallbackURL: string } } };
type ConfigPwa = { pwa: { manifest: { icons: { src: string; purpose?: string }[] }; generateSW: { globPatterns: string[]; runtimeCaching: Regla[] } } };

async function configPwa(): Promise<ConfigPwa['pwa']> {
  vi.stubGlobal("defineNuxtConfig", (config: unknown) => config);
  const { default: config } = await import("../../nuxt.config");
  vi.unstubAllGlobals();
  return (config as unknown as ConfigPwa).pwa;
}

async function patronNavegacion(): Promise<Patron> {
  const [regla] = (await configPwa()).generateSW.runtimeCaching;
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

  it("sin red, toda navegación tiene la página offline precacheada como respaldo", async () => {
    const pwa = await configPwa();
    expect(pwa.generateSW.globPatterns).toContain("offline.html");
    const reglas = pwa.generateSW.runtimeCaching;
    expect(reglas.every((r) => r.options.precacheFallback?.fallbackURL === "/offline.html")).toBe(true);
    const ultima = new Function(`return (${reglas.at(-1)!.urlPattern.toString()})`)() as Patron;
    expect(ultima(navegar("/admin"))).toBe(true);
    expect(reglas.at(-1)!.handler).toBe("NetworkOnly");
  });

  it("el ícono maskable es uno propio con margen, no el estándar", async () => {
    const { icons } = (await configPwa()).manifest;
    expect(icons.find((i) => i.purpose === "maskable")?.src).toBe("/pwa-maskable-512.png");
  });
});
