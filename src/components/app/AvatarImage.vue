<script setup lang="ts">
import defaultGroup from "@/assets/images/default-group.svg";
import defaultUser from "@/assets/images/default-user.svg";
import { computed, ref } from "vue";

const props = withDefaults(
  defineProps<{
    src?: string | null;
    alt: string;
    kind?: "user" | "group";
  }>(),
  { kind: "user" },
);

/** The address that did not load. A new address gets its own try. */
const failedSrc = ref<string | null>(null);

const shown = computed(() => {
  if (props.src && props.src !== failedSrc.value) return props.src;

  return props.kind === "group" ? defaultGroup : defaultUser;
});
</script>

<template>
  <img
    :src="shown"
    :alt="alt"
    class="w-full h-full object-cover"
    @error="failedSrc = src ?? null"
  />
</template>
