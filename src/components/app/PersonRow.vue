<script setup lang="ts">
import type { Person } from "@/types/user";
import AvatarImage from "./AvatarImage.vue";

defineProps<{
  person: Person;
  /** Choosing people for a group. The server refuses someone who is blocked. */
  forGroup?: boolean;
}>();
</script>

<template>
  <button
    type="button"
    :disabled="forGroup && person.is_blocked"
    class="flex w-full cursor-pointer items-center gap-3 border-b border-neutral-300 px-4 py-3 text-left transition-colors enabled:hover:bg-neutral-border/50 disabled:cursor-default"
  >
    <div
      class="size-10 shrink-0 overflow-hidden rounded-full bg-primary-lighter"
      :class="{ 'opacity-50': forGroup && person.is_blocked }"
    >
      <AvatarImage :src="person.avatar" :alt="`avatar-${person.username}`" />
    </div>

    <div class="min-w-0 flex-1">
      <p class="truncate text-sm font-medium">{{ person.username }}</p>
      <p v-if="person.is_blocked" class="text-xs text-red-500">
        {{ forGroup ? "Unblock to add" : "Blocked" }}
      </p>
      <p v-else-if="person.about" class="truncate text-xs">
        {{ person.about }}
      </p>
    </div>
  </button>
</template>
