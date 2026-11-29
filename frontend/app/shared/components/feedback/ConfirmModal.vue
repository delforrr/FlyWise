<script setup lang="ts">
import type { ButtonProps } from "@nuxt/ui";

/**
 * Confirmación de una acción destructiva o irreversible. El contenido explica la
 * consecuencia; mientras se confirma, el modal no se puede cerrar.
 */
const open = defineModel<boolean>("open", { required: true });
withDefaults(
  defineProps<{
    title: string;
    description?: string;
    confirmLabel: string;
    confirmColor?: ButtonProps["color"];
    confirmIcon?: string;
    loading?: boolean;
    error?: string;
  }>(),
  { description: undefined, confirmColor: "error", confirmIcon: undefined, loading: false, error: "" },
);
const emit = defineEmits<{ confirm: [] }>();
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    :description="description"
    :dismissible="!loading"
    :close="!loading"
  >
    <template #body>
      <slot />
      <UAlert
        v-if="error"
        color="error"
        variant="soft"
        :description="error"
        class="mt-4"
        role="alert"
      />
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-3">
        <UButton
          color="neutral"
          variant="outline"
          :disabled="loading"
          @click="open = false"
        >
          Cancelar
        </UButton>
        <UButton :color="confirmColor" :icon="confirmIcon" :loading="loading" @click="emit('confirm')">
          {{ confirmLabel }}
        </UButton>
      </div>
    </template>
  </UModal>
</template>
