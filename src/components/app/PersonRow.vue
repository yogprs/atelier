<script setup lang="ts">
import type { Person } from "@/types/user";
import AvatarImage from "./AvatarImage.vue";

defineProps<{ person: Person }>();
</script>

<template>
  <button
    type="button"
    class="flex w-full cursor-pointer items-center gap-3 border-b border-neutral-300 px-4 py-3 text-left transition-colors hover:bg-neutral-border/50"
  >
    <div class="size-10 shrink-0 overflow-hidden rounded-full bg-primary-lighter">
      <AvatarImage :src="person.avatar" :alt="`avatar-${person.username}`" />
    </div>

    <div class="min-w-0 flex-1">
      <p class="truncate text-sm font-medium">{{ person.username }}</p>
      <p v-if="person.is_blocked" class="text-xs text-red-500">Blocked</p>
      <p v-else-if="person.about" class="truncate text-xs">
        {{ person.about }}
      </p>
    </div>
  </button>
</template>
