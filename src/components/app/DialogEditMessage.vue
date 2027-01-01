<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Button, Dialog, Textarea } from "primevue";
import { useBackCloses } from "@/composables/useBackCloses";
import {
  editMessage,
  messageErrorText,
} from "@/services/messages/messageService";
import { MAX_TEXT_LENGTH } from "@/stores/outbox";
import type { Message } from "@/types/chatMessage";
import type { MessageEdit } from "@/types/websocket";

/** Closed without a message. */
const props = defineProps<{ message: Message | null }>();
const emit = defineEmits<{ close: []; saved: [edit: MessageEdit] }>();

const text = ref("");
const saving = ref(false);
const error = ref("");

const visible = computed({
  get: () => props.message !== null,
  set: (isVisible) => {
    if (!isVisible && !saving.value) emit("close");
  },
});

useBackCloses(visible);

// By id, because the message itself is replaced when its chat is loaded again.
watch(
  () => props.message?.id,
  () => {
    if (!props.message) return;
    text.value = props.message.content;
    error.value = "";
  },
);

const length = computed(() => [...text.value].length);
const isTooLong = computed(() => length.value > MAX_TEXT_LENGTH);
const canSave = computed(() => !!text.value.trim() && !isTooLong.value);

const save = async (): Promise<void> => {
  const message = props.message;
  if (!message || !canSave.value || saving.value) return;
  if (text.value === message.content) {
    emit("close");
    return;
  }

  saving.value = true;
  error.value = "";
  try {
    emit("saved", await editMessage(message.id, text.value));
    emit("close");
  } catch (cause) {
    console.error(cause);
    error.value = messageErrorText(cause, "edit");
  } finally {
    saving.value = false;
  }
};

/** Enter saves, like it sends below the chat. With Shift it starts a new line. */
const onEnter = (event: KeyboardEvent) => {
  // This Enter chooses a word, in languages that are typed with more than one key.
  if (event.shiftKey || event.isComposing) return;
  event.preventDefault();
  void save();
};
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    header="Edit message"
    :closable="!saving"
    :close-on-escape="!saving"
    :style="{ width: '440px' }"
    :pt="{
      root: 'bg-white! rounded-2xl! shadow-2xl! border border-neutral-100! text-black! max-w-[calc(100vw-2rem)]',
      header: 'gap-2',
    }"
  >
    <form id="edit-message" class="flex flex-col gap-2" @submit.prevent="save">
      <Textarea
        v-model="text"
        aria-label="Message"
        :placeholder="message?.attachments?.length ? 'Add a caption' : ''"
        rows="4"
        autofocus
        :disabled="saving"
        class="w-full resize-none"
        @keydown.enter="onEnter"
      />
      <p v-if="isTooLong" role="alert" class="text-sm text-red-600">
        A message can have up to {{ MAX_TEXT_LENGTH.toLocaleString("en") }}
        characters. This one has {{ length.toLocaleString("en") }}.
      </p>
      <p v-else-if="error" role="alert" class="text-sm text-red-600">
        {{ error }}
      </p>
    </form>

    <template #footer>
      <Button
        label="Cancel"
        text
        severity="secondary"
        class="text-neutral-600!"
        :disabled="saving"
        @click="visible = false"
      />
      <Button
        type="submit"
        form="edit-message"
        label="Save"
        :disabled="!canSave"
        :loading="saving"
      />
    </template>
  </Dialog>
</template>
