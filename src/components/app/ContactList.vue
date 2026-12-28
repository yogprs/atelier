<script setup lang="ts">
import { onMounted, toRef } from "vue";
import { Icon } from "@iconify/vue";
import { useContacts } from "@/composables/useContacts";
import type { Person } from "@/types/user";
import PersonRow from "./PersonRow.vue";

const props = defineProps<{
  /** Filters the contacts. `findPeople` looks for it among everyone else. */
  search: string;
  forGroup?: boolean;
}>();

const emit = defineEmits<{
  (e: "select", person: Person): void;
}>();

const {
  term,
  groupedContacts,
  emptyMessage,
  loadContacts,
  otherPeople,
  searchStatus,
  searchError,
  findPeople,
} = useContacts(toRef(props, "search"));

defineExpose({ findPeople });

onMounted(loadContacts);
</script>

<template>
  <div
    class="scroll-user bg-neutral-inputBg shadow border border-neutral-300 rounded-xl mb-4 h-fit overflow-y-auto"
  >
    <p
      v-if="emptyMessage"
      role="status"
      class="px-4 py-6 text-center text-sm text-neutral-500"
    >
      {{ emptyMessage }}
      <span v-if="!term" class="block">
        Type a full username or email to find someone.
      </span>
    </p>

    <div v-for="(group, letter) in groupedContacts" :key="letter">
      <div
        class="sticky top-0 z-10 bg-neutral-inputBg px-4 py-2 text-xs font-semibold text-neutral-500"
      >
        {{ letter }}
      </div>
      <PersonRow
        v-for="person in group"
        :key="person.id"
        :person="person"
        :for-group="forGroup"
        @click="emit('select', person)"
      />
    </div>

    <!-- People who are not saved yet -->
    <template v-if="term">
      <button
        v-if="searchStatus === 'idle' || searchStatus === 'failed'"
        type="button"
        class="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left text-sm text-primary-base transition-colors hover:bg-neutral-border/50"
        @click="findPeople"
      >
        <Icon icon="material-symbols:person-search" class="size-6 shrink-0" />
        <span class="min-w-0 truncate">Find “{{ term }}” on Atelier</span>
      </button>

      <p
        v-if="searchStatus === 'failed'"
        role="alert"
        class="px-4 pb-4 text-sm text-red-500"
      >
        {{ searchError }}
      </p>
      <p
        v-else-if="searchStatus === 'searching'"
        role="status"
        class="px-4 py-3 text-sm text-neutral-500"
      >
        Searching...
      </p>
      <template v-else-if="searchStatus === 'done'">
        <div class="px-4 py-2 text-xs font-semibold text-neutral-500">
          On Atelier
        </div>
        <PersonRow
          v-for="person in otherPeople"
          :key="person.id"
          :person="person"
          :for-group="forGroup"
          @click="emit('select', person)"
        />
        <p
          v-if="!otherPeople.length"
          role="status"
          class="px-4 pb-4 text-sm text-neutral-500"
        >
          Nobody else found. The username has to be complete, and an email only
          finds people who have confirmed it.
        </p>
      </template>
    </template>
  </div>
</template>

<style scoped>
.scroll-user::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

.scroll-user::-webkit-scrollbar-track {
  background: #f1f1f1;
  border-radius: 4px;
}

.scroll-user::-webkit-scrollbar-thumb {
  background: #888;
  border-radius: 4px;
}

.scroll-user::-webkit-scrollbar-thumb:hover {
  background: #555;
}
</style>
