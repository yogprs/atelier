<script setup lang="ts">
import { ConfirmDialog, Toast } from "primevue";
import { useAuthStore } from "./stores/auth";
import { onMounted } from "vue";
import { useWebSocketStore } from "./stores/websocket";
import gsap from "gsap";

const auth = useAuthStore();
const websocket = useWebSocketStore();

gsap.ticker.lagSmoothing(0);

onMounted(async () => {
  await auth.init();

  if (auth.isAuthenticated) {
    websocket.connect();
  }
});
</script>

<template>
  <RouterView />
  <Toast />
  <ConfirmDialog
    :style="{ width: '400px' }"
    :pt="{
      root: 'bg-white! rounded-2xl! shadow-2xl! border border-neutral-100! text-black!',
    }"
  />
</template>
