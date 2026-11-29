<template>
  <!-- Pantalla de espera del mapa: radar animado mientras MapLibre y Deck.gl terminan de cargar. -->
  <div
    class="absolute inset-0 z-30 flex flex-col items-center justify-center bg-background/85 backdrop-blur-md"
  >
    <div class="relative flex items-center justify-center">
      <div
        class="relative w-48 h-48 sm:w-56 sm:h-56 rounded-full border border-primary/30 flex items-center justify-center overflow-hidden bg-surface-elevated/40 shadow-[0_0_35px_rgba(56,189,248,0.15)]"
      >
        <div
          class="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-primary/20 pointer-events-none"
        />
        <div
          class="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-primary/20 pointer-events-none"
        />

        <div
          class="absolute w-36 h-36 sm:w-40 sm:h-40 rounded-full border border-dashed border-primary/25 pointer-events-none"
        />
        <div
          class="absolute w-20 h-20 sm:w-24 sm:h-24 rounded-full border border-primary/35 pointer-events-none"
        />

        <div
          class="absolute inset-0 rounded-full radar-sweep-beam pointer-events-none"
        >
          <div
            class="absolute top-0 right-1/2 w-0.5 h-1/2 bg-linear-to-t from-primary to-transparent origin-bottom shadow-[0_0_8px_rgba(56,189,248,0.8)]"
          />
        </div>

        <div
          class="absolute top-7 right-10 w-2 h-2 rounded-full bg-primary/80 animate-ping pointer-events-none"
        />
        <div
          class="absolute top-7 right-10 w-2 h-2 rounded-full bg-primary pointer-events-none"
        />
        <div
          class="absolute bottom-10 left-8 w-1.5 h-1.5 rounded-full bg-emerald-400/90 animate-pulse pointer-events-none"
        />

        <div
          class="relative z-10 w-11 h-11 rounded-full border border-primary/70 bg-surface-elevated/95 flex items-center justify-center shadow-[0_0_15px_rgba(56,189,248,0.4)]"
        >
          <UIcon
            name="i-lucide-plane"
            class="w-5 h-5 text-primary animate-pulse"
          />
        </div>
      </div>
    </div>

    <div class="mt-6 flex flex-col items-center gap-1.5 text-center">
      <div class="flex items-center gap-2">
        <span class="relative flex h-2 w-2">
          <span
            class="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"
          />
          <span
            class="relative inline-flex rounded-full h-2 w-2 bg-primary"
          />
        </span>
        <span
          class="font-mono text-xs font-semibold text-text-main tracking-widest uppercase"
        >
          FlyWise - Explorador Global
        </span>
      </div>
      <span
        class="font-mono text-2xs text-text-muted tracking-wider uppercase"
      >
        Cargando mapa interactivo, esto puede tomar tiempo...
      </span>
    </div>
  </div>
</template>

<style scoped>
@keyframes radar-sweep {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

.radar-sweep-beam {
  background: conic-gradient(
    from 0deg,
    rgba(56, 189, 248, 0.4) 0deg,
    rgba(56, 189, 248, 0.12) 35deg,
    transparent 70deg,
    transparent 360deg
  );
}

@media (prefers-reduced-motion: no-preference) {
  .radar-sweep-beam {
    animation: radar-sweep 2.8s linear infinite;
  }
}
</style>
