<script setup lang="ts">
import { ConfirmDialog, Toast } from "primevue";
import { useAuthStore } from "./stores/auth";
import { onMounted } from "vue";
import { useWebSocketStore } from "./stores/websocket";
import gsap from "gsap";
import { useVisibleHeight } from "./composables/useVisibleHeight";

const auth = useAuthStore();
const websocket = useWebSocketStore();

gsap.ticker.lagSmoothing(0);
useVisibleHeight();

onMounted(async () => {
  await auth.init();

  if (auth.isAuthenticated) {
    websocket.connect();
  }
});
</script>

<template>
  <RouterView />
  <Toast
    :breakpoints="{
      '480px': { width: 'calc(100vw - 2rem)', right: '1rem' },
    }"
  />
  <ConfirmDialog
    :style="{ width: '400px' }"
    :pt="{
      root: 'bg-white! rounded-2xl! shadow-2xl! border border-neutral-100! text-black! max-w-[calc(100vw-2rem)]',
      title: 'wrap-anywhere',
      header: 'gap-2',
    }"
  />
</template>
