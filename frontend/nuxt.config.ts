// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: "2026-11-23",

  devtools: { enabled: true },

  routeRules: {
    // Fuentes de datos se fusionó con Cargas; los marcadores guardados siguen funcionando.
    "/admin/servicios": { redirect: "/admin" },
    "/admin/indicadores": { redirect: "/admin" },
    "/api/**": { proxy: `${process.env.FLYWISE_API_URL || process.env.BACKEND_URL || "http://127.0.0.1:3001"}/api/**` },
  },

  experimental: {
    viewTransition: true,

    // DX: plugin de TypeScript de Nuxt (dxup) y un único watcher compartido con Vite.
    typescriptPlugin: true,
    watcher: "builder",

    // Tipa las rutas de navegación y sus parámetros; complementa el diagnóstico NUXT_B4025.
    typedPages: true,

    // Producción: matcher de rutas construido una sola vez (no registramos rutas en runtime),
    // error.vue renderizado en la misma request, boundary de SSR, preloads al prefetch y 404 temprano.
    staticRoutes: true,
    inlineErrorRendering: true,
    ssrErrorBoundary: true,
    prefetchPreloadTags: true,
    early404: true,

    // Cliente y servidor compilan en paralelo. Si @vite-pwa necesita leer el output del otro
    // entorno, desactivar con parallelBuild: false.
    viteEnvironmentApi: true,
  },

  modules: ["@nuxt/ui", "@nuxt/image", "@nuxt/eslint", "@vite-pwa/nuxt"],

  // Las fuentes se descargan en el build y se sirven desde el propio dominio (sin conexión
  // a Google en cada visita). Las familias son las que usa app/assets/css/theme.css.
  fonts: {
    families: [
      { name: "Geist", provider: "google", weights: [400, 500, 600, 700, 800] },
      { name: "Plus Jakarta Sans", provider: "google", weights: [400, 500, 600, 700], styles: ["normal", "italic"] },
      { name: "JetBrains Mono", provider: "google", weights: [400, 500, 600, 700] },
    ],
  },

  // Las fotos de turismo vienen de Wikimedia Commons: @nuxt/image las redimensiona y
  // convierte desde el servidor. Sin este permiso, ipx rechaza los orígenes externos.
  image: {
    domains: ["upload.wikimedia.org"],
  },

  // Todos los componentes de cada feature se registran por nombre; los nombres son únicos en el proyecto.
  components: [
    {
      path: "~/features",
      pattern: "*/components/**",
      pathPrefix: false,
    },
    {
      path: "~/shared/components",
      pathPrefix: false,
    },
  ],

  imports: {
    dirs: [
      "features/*/composables",
      "features/*/utils",
      "shared/composables",
      "shared/utils",
    ],
  },

  icon: {
    localApiEndpoint: "/_icons",
    serverBundle: {
      collections: ["lucide", "flagpack"],
    },
  },

  css: ["maplibre-gl/dist/maplibre-gl.css", "~/app.css"],

  build: {
    transpile: [
      /@deck\.gl/,
      /@probe\.gl/,
      /@loaders\.gl/,
      /@luma\.gl/,
      /@math\.gl/,
      "maplibre-gl",
    ],
  },

  vite: {
    optimizeDeps: {
      include: [
        "maplibre-gl",
        "@deck.gl/core",
        "@deck.gl/layers",
        "@deck.gl/mapbox",
        "@probe.gl/stats",
        "@probe.gl/env",
        "@probe.gl/log",
        "@loaders.gl/core",
        "@loaders.gl/images",
        "@luma.gl/core",
        "@luma.gl/engine",
        "@luma.gl/webgl",
        "@luma.gl/shadertools",
        "@math.gl/core",
        "@math.gl/web-mercator",
        "mjolnir.js",
        "gl-matrix",
        "@vue/devtools-core",
      ],
    },
  },

  // PWA instalable: el service worker precachea el shell (JS, CSS, íconos, estilos del mapa)
  // y las páginas públicas visitadas, para abrir sin conexión con un aviso. La API nunca se
  // cachea: el SRS asume conexión y los datos deben ser los publicados. /admin y /login
  // tampoco: su HTML depende de la sesión y no debe quedar guardado en el dispositivo.
  // /destinos no funciona sin conexión (sus fuentes externas son en vivo): tampoco se guarda.
  pwa: {
    registerType: "prompt",
    manifest: {
      name: "FlyWise — Inteligencia de vuelos",
      short_name: "FlyWise",
      description: "Puntualidad histórica de rutas aéreas comerciales.",
      lang: "es",
      theme_color: "#0b1220",
      background_color: "#0b1220",
      display: "standalone",
      id: "/",
      scope: "/",
      start_url: "/",
      icons: [
        { src: "/pwa-192.png", sizes: "192x192", type: "image/png" },
        { src: "/pwa-512.png", sizes: "512x512", type: "image/png" },
        // Con margen: Android recorta los maskable a un círculo del 80 % del lado.
        { src: "/pwa-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    generateSW: {
      globPatterns: ["**/*.{js,css,svg,png,woff2,json}", "offline.html"],
      // El HTML se renderiza en el servidor: no hay un shell único que sirva para toda navegación.
      // Sin red, lo no guardado muestra la página estática offline.html (precacheFallback).
      navigateFallback: null,
      runtimeCaching: [
        {
          // Workbox serializa esta función en el service worker: no puede usar nada de afuera.
          urlPattern: ({ request, url }) =>
            request.mode === "navigate" && !/^\/(api|admin|login|destinos)(\/|$)/.test(url.pathname),
          handler: "NetworkFirst",
          options: {
            cacheName: "paginas", networkTimeoutSeconds: 4, expiration: { maxEntries: 20 },
            precacheFallback: { fallbackURL: "/offline.html" },
          },
        },
        {
          // Admin, login y destinos no se guardan, pero sin red muestran el aviso en vez del error del navegador.
          urlPattern: ({ request }) => request.mode === "navigate",
          handler: "NetworkOnly",
          options: { precacheFallback: { fallbackURL: "/offline.html" } },
        },
      ],
    },
    client: { periodicSyncForUpdates: 3600 },
    devOptions: { enabled: false },
  },

  ui: {
    theme: {
      colors: [
        "primary",
        "secondary",
        "tertiary",
        "success",
        "info",
        "warning",
        "error",
      ],
    },
  },

  app: {
    head: {
      htmlAttrs: { lang: "es" },
      title: "FlyWise — Inteligencia de vuelos comerciales",
      meta: [
        { charset: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { name: "theme-color", content: "#0b1220" },
        {
          name: "description",
          content:
            "Plataforma de inteligencia de rutas y puntualidad de vuelos comerciales.",
        },
      ],
      link: [
        { rel: "icon", type: "image/svg+xml", href: "/icon.svg" },
        { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      ],
    },
  },
});
