<script setup lang="ts">
import type { Person } from "@/types/user";
import { Icon } from "@iconify/vue";
import { useReport } from "@/composables/useReport";
import AvatarImage from "../AvatarImage.vue";

const { report } = useReport();

defineProps<{
  person: Person;
  busy: boolean;
}>();

const emit = defineEmits<{
  (e: "close" | "add" | "remove" | "block" | "unblock"): void;
}>();
</script>

<template>
  <div
    class="flex flex-col h-full bg-neutral-bg w-full max-w-md max-lg:max-w-none border-l border-neutral-border/50 overflow-hidden overflow-y-auto relative"
  >
    <!-- Header -->
    <div
      class="flex items-center gap-6 px-6 py-4 bg-neutral-white sticky top-0 z-20 shadow-sm"
    >
      <button
        @click="emit('close')"
        class="touch-target p-2 -ml-2 hover:bg-neutral-border/50 rounded-full transition-colors flex items-center justify-center cursor-pointer"
      >
        <Icon icon="carbon:close" class="text-xl" />
      </button>
      <h2 class="text-base font-medium">Contact info</h2>
    </div>

    <!-- Profile Info -->
    <div class="flex flex-col items-center py-6 px-4 mb-2 shadow-sm">
      <div
        class="w-48 h-48 rounded-full overflow-hidden mb-5 bg-neutral-bg shrink-0 group"
      >
        <AvatarImage :src="person.avatar" alt="Avatar" />
      </div>
      <h1 class="max-w-full text-2xl font-normal mb-1 text-center wrap-anywhere">
        {{ person.username }}
      </h1>

      <!-- Action Buttons -->
      <div class="flex items-center justify-center gap-2 sm:gap-4 mt-6 w-full">
        <button
          class="flex flex-col items-center justify-center gap-1 hover:bg-neutral-border/50 max-w-20 min-w-0 flex-1 py-2 rounded-xl transition-colors"
        >
          <Icon icon="carbon:chat" class="text-2xl mb-1" />
          <span class="text-sm">Message</span>
        </button>
        <button
          class="flex flex-col items-center justify-center gap-1 hover:bg-neutral-border/50 max-w-20 min-w-0 flex-1 py-2 rounded-xl transition-colors"
        >
          <Icon icon="carbon:phone" class="text-2xl mb-1" />
          <span class="text-sm">Audio</span>
        </button>
        <button
          class="flex flex-col items-center justify-center gap-1 hover:bg-neutral-border/50 max-w-20 min-w-0 flex-1 py-2 rounded-xl transition-colors"
        >
          <Icon icon="carbon:video" class="text-2xl mb-1" />
          <span class="text-sm">Video</span>
        </button>
        <button
          class="flex flex-col items-center justify-center gap-1 hover:bg-neutral-border/50 max-w-20 min-w-0 flex-1 py-2 rounded-xl transition-colors"
        >
          <Icon icon="carbon:search" class="text-2xl mb-1" />
          <span class="text-sm">Search</span>
        </button>
      </div>
    </div>

    <!-- About -->
    <div v-if="person.about" class="px-6 py-4 mb-2 shadow-sm">
      <h3 class="text-sm mb-1">About</h3>
      <p class="text-base whitespace-pre-line wrap-break-word">
        {{ person.about }}
      </p>
    </div>

    <!-- Media, Links, Docs -->
    <div
      class="px-6 py-4 mb-2 shadow-sm flex items-center justify-between cursor-pointer hover:bg-neutral-border/50 transition-colors"
    >
      <span class="text-base">Media, links, and docs</span>
      <div class="flex items-center gap-1">
        <span class="text-sm">24</span>
        <Icon icon="carbon:chevron-right" class="text-xl" />
      </div>
    </div>

    <!-- Settings -->
    <div class="flex flex-col mb-2 shadow-sm">
      <div
        class="px-6 py-4 flex items-center justify-between cursor-pointer hover:bg-neutral-border/50 transition-colors"
      >
        <span class="text-base">Mute notifications</span>
        <div class="w-10 h-5 rounded-full flex items-center p-1 cursor-pointer">
          <div class="w-4 h-4 rounded-full shadow-sm"></div>
        </div>
      </div>
      <div
        class="px-6 py-4 flex items-center justify-between cursor-pointer hover:bg-neutral-border/50 transition-colors"
      >
        <span class="text-base">Custom notifications</span>
      </div>
      <div
        class="px-6 py-4 flex items-center justify-between cursor-pointer hover:bg-neutral-border/50 transition-colors"
      >
        <span class="text-base">Media visibility</span>
      </div>
    </div>

    <!-- Security & Privacy -->
    <div class="flex flex-col mb-2 shadow-sm">
      <div
        class="px-6 py-4 flex items-center justify-between cursor-pointer hover:bg-neutral-border/50 transition-colors"
      >
        <div class="flex items-center gap-3">
          <Icon icon="carbon:time" class="text-xl" />
          <span class="text-base">Disappearing messages</span>
        </div>
        <span class="text-sm">Off</span>
      </div>
    </div>

    <!-- Danger Zone -->
    <div class="flex flex-col mb-6 shadow-sm mt-2">
      <button
        type="button"
        :disabled="busy"
        class="px-6 py-4 flex items-center gap-4 cursor-pointer transition-colors hover:bg-neutral-border/50"
        @click="person.is_contact ? emit('remove') : emit('add')"
      >
        <Icon
          :icon="person.is_contact ? 'lucide:user-minus' : 'lucide:user-plus'"
          class="text-xl"
        />
        <span class="text-base">{{
          person.is_contact ? "Remove from contacts" : "Add to contacts"
        }}</span>
      </button>
      <button
        type="button"
        :disabled="busy"
        class="px-6 py-4 flex items-center gap-4 cursor-pointer transition-colors text-red-500 hover:bg-red-500/10"
        @click="person.is_blocked ? emit('unblock') : emit('block')"
      >
        <Icon icon="lucide:ban" class="text-xl shrink-0" />
        <span class="text-base truncate">
          {{ person.is_blocked ? "Unblock" : "Block" }} {{ person.username }}
        </span>
      </button>
      <button
        type="button"
        class="px-6 py-4 flex items-center gap-4 cursor-pointer transition-colors text-red-500 hover:bg-red-500/10"
        @click="
          report({
            type: 'user',
            id: person.id,
            name: person.username,
            userId: person.id,
            isBlocked: person.is_blocked,
          })
        "
      >
        <Icon icon="carbon:warning-alt" class="text-xl shrink-0" />
        <span class="text-base truncate">Report {{ person.username }}</span>
      </button>
    </div>
  </div>
</template>
