<script setup lang="ts">
import AccountNotices from "@/components/app/AccountNotices.vue";
import AppSidebar from "@/components/app/AppSidebar.vue";
import DialogReport from "@/components/app/DialogReport.vue";
import { useRoomStore } from "@/stores/room";

const roomStore = useRoomStore();
</script>

<template>
  <div class="w-full h-dvh bg-neutral-bg text-black overflow-hidden">
    <div class="flex h-full flex-row">
      <!-- On a phone the open chat takes the whole screen. -->
      <AppSidebar
        :class="{
          'max-md:hidden': $route.name === 'chatsView' && roomStore.selectedRoom,
        }"
      />
      <div class="flex-1 min-w-0 h-full">
        <router-view />
      </div>
    </div>

    <DialogReport />
    <AccountNotices />
  </div>
</template>
