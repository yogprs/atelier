<script setup lang="ts">
import AccountNotices from "@/components/app/AccountNotices.vue";
import AppSidebar from "@/components/app/AppSidebar.vue";
import DialogReport from "@/components/app/DialogReport.vue";
import { useRoomStore } from "@/stores/room";

const roomStore = useRoomStore();
</script>

<template>
  <div class="w-full h-full bg-neutral-bg text-black overflow-hidden">
    <!-- On a phone the menu is at the bottom, so the list gets the whole width. -->
    <div class="flex h-full flex-row max-sm:flex-col-reverse">
      <!-- On a phone the open chat takes the whole screen. -->
      <AppSidebar
        :class="{
          'max-md:hidden': $route.name === 'chatsView' && roomStore.selectedRoom,
        }"
      />
      <div class="flex-1 min-w-0 h-full max-sm:min-h-0">
        <router-view />
      </div>
    </div>

    <DialogReport />
    <AccountNotices />
  </div>
</template>
