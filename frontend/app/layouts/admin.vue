<script setup lang="ts">
import type { ButtonProps } from "@nuxt/ui";
import { gruposPara } from "~/features/auth/utils/permisos";
const { user, logout } = useAuth();
const username = computed(() => user.value?.correo.split("@")[0] ?? "");
const signingOut = ref(false);
const logoutError = ref("");
async function signOut() {
  signingOut.value = true;
  logoutError.value = "";
  try {
    await logout();
  } catch {
    logoutError.value = "No pudimos cerrar la sesión. Intentá nuevamente.";
  } finally {
    signingOut.value = false;
  }
}

const menuOpen = ref(false);
// ButtonProps no declara los atributos ARIA, pero UDrawer los pasa al botón de cierre.
const cerrarMenu = { "aria-label": "Cerrar menú" } as ButtonProps;
const route = useRoute();
const isUsersPage = computed(() => route.path.startsWith("/admin/usuarios"));
const grupos = computed(() => gruposPara(user.value?.rol).map(({ grupo, secciones }) => ({
  grupo,
  enlaces: secciones.map(({ label, to, icon }) => ({
    label, to, icon, exact: true, onSelect: () => { menuOpen.value = false; },
  })),
})));
/** Barra: un desplegable por tema. Menú lateral: los mismos temas como encabezados. */
const barra = computed(() => grupos.value.map(({ grupo, enlaces }) => {
  const active = enlaces.some((enlace) => enlace.to === route.path);
  const [unico] = enlaces;
  return enlaces.length === 1 && unico ? { label: unico.label, to: unico.to, active } : { label: grupo, children: enlaces, active };
}));
const lateral = computed(() => grupos.value.map(({ grupo, enlaces }) => [{ label: grupo, type: "label" as const }, ...enlaces]));
</script>

<template>
  <div
    class="min-h-screen bg-background text-text-main flex flex-col font-sans"
  >
    <a href="#admin-content" class="sr-only focus:not-sr-only focus:fixed focus:inset-s-4 focus:top-2 focus:z-50 focus:rounded-md focus:bg-surface-card focus:px-4 focus:py-3 focus:ring-2 focus:ring-primary">
      Ir al contenido
    </a>
    <header class="sticky top-0 z-40 border-b border-border-subtle bg-surface-card">
      <div
        class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2"
      >
        <div class="flex items-center gap-3">
          <NuxtLink to="/" class="flex items-center gap-2 group cursor-pointer">
            <span
              class="font-display font-bold text-xl text-text-main tracking-tight group-hover:text-primary transition-colors"
            >
              FlyWise
            </span>
          </NuxtLink>
          <span class="hidden sm:inline text-sm text-text-muted">Administración</span>
        </div>

        <div class="flex items-center gap-1.5 sm:gap-3">
          <UButton
            to="/explorar"
            variant="outline"
            color="neutral"
            size="xs"
            icon="i-lucide-globe"
            class="hidden xl:inline-flex"
          >
            Ver mapa
          </UButton>

          <ThemeToggle />
          <UButton
            icon="i-lucide-log-out"
            variant="ghost"
            color="neutral"
            size="xs"
            :loading="signingOut"
            aria-label="Cerrar sesión"
            @click="signOut"
            ><span class="hidden sm:inline">Salir</span></UButton
          >

          <USeparator v-if="!isUsersPage" orientation="vertical" class="h-4" />

          <div
            v-if="!isUsersPage && user"
            class="flex items-center gap-2"
            :title="user.correo"
          >
            <UAvatar
              :alt="username"
              size="xs"
              class="text-xs font-semibold"
            />
            <span
              class="sr-only xl:not-sr-only xl:max-w-28 xl:truncate text-xs text-text-muted"
            >
              {{ username }}
            </span>
          </div>
          <UDrawer
            v-model:open="menuOpen"
            direction="right"
            title="Administración"
            :handle="false"
            :close="cerrarMenu"
            :ui="{ content: 'w-[min(22rem,calc(100vw-2rem))]', body: 'overflow-y-auto' }"
          >
            <UButton
              class="min-h-11 xl:hidden"
              icon="i-lucide-menu"
              variant="ghost"
              color="neutral"
              aria-label="Abrir menú administrativo"
            />
            <template #body>
              <UNavigationMenu
                :items="lateral"
                orientation="vertical"
                color="neutral"
                aria-label="Navegación administrativa"
                :ui="{ link: 'min-h-11' }"
              />
            </template>
            <template #footer>
              <UButton to="/explorar" icon="i-lucide-globe" color="neutral" variant="ghost" @click="menuOpen = false">
                Ver mapa
              </UButton>
            </template>
          </UDrawer>
        </div>
      </div>
      <UNavigationMenu
        :items="barra"
        color="neutral"
        variant="link"
        aria-label="Navegación administrativa"
        class="hidden max-w-7xl mx-auto px-8 pb-2 xl:flex"
        :ui="{ root: 'justify-start gap-0', link: 'whitespace-nowrap', linkLabel: 'overflow-visible' }"
      />
    </header>

    <!-- Contenedor Principal -->
    <main id="admin-content" tabindex="-1" class="scroll-mt-32 flex-1 min-w-0 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <p v-if="logoutError" role="alert" class="mb-4 text-sm text-error">
        {{ logoutError }}
      </p>
      <slot />
    </main>

  </div>
</template>
