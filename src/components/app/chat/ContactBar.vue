<script setup lang="ts">
import { Button } from "primevue";

/** Shown above a chat with someone who is not saved. Anyone can write first. */
defineProps<{
  username: string;
  busy: boolean;
}>();

const emit = defineEmits<{
  (e: "add"): void;
  (e: "block"): void;
  (e: "report"): void;
}>();
</script>

<template>
  <!-- Not on a phone on its side with the keyboard open, there is no room for it. -->
  <div
    class="flex [@media(height<15rem)]:hidden shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-neutral-border bg-neutral-bg px-4 py-2"
  >
    <p class="min-w-0 max-w-full truncate text-sm text-neutral-600">
      {{ username }} is not in your contacts.
    </p>
    <div class="flex shrink-0 gap-2">
      <Button
        size="small"
        variant="text"
        severity="danger"
        label="Report"
        @click="emit('report')"
      />
      <Button
        size="small"
        variant="text"
        severity="danger"
        label="Block"
        :disabled="busy"
        @click="emit('block')"
      />
      <Button
        size="small"
        label="Add to contacts"
        :disabled="busy"
        @click="emit('add')"
      />
    </div>
  </div>
</template>
