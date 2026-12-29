<script setup lang="ts">
import { ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Icon } from "@iconify/vue";
import { Button } from "primevue";
import AvatarImage from "@/components/app/AvatarImage.vue";
import { openChatRoute } from "@/composables/useChatPage";
import { usePersonActions } from "@/composables/usePersonActions";
import { useReport } from "@/composables/useReport";
import { ApiError } from "@/lib/apiClient";
import { getPerson } from "@/services/contacts/contactService";
import { useAuthStore } from "@/stores/auth";
import { useRoomStore } from "@/stores/room";
import type { Person } from "@/types/user";

const props = defineProps<{ id: string }>();

const auth = useAuthStore();
const roomStore = useRoomStore();
const route = useRoute();
const router = useRouter();
const { report } = useReport();

const person = ref<Person | null>(null);
const status = ref<"loading" | "ready" | "missing" | "failed">("loading");
const { busy, add, remove, block, unblock } = usePersonActions(person);

const load = async (): Promise<void> => {
  const id = props.id;
  person.value = null;
  status.value = "loading";
  try {
    const result = await getPerson(id);
    // Another profile was opened while this was loading.
    if (id !== props.id) return;
    person.value = result;
    status.value = result ? "ready" : "missing";
  } catch (error) {
    console.error(error);
    if (id !== props.id) return;
    const isMissing =
      error instanceof ApiError && [400, 404].includes(error.status);
    status.value = isMissing ? "missing" : "failed";
  }
};

watch(() => props.id, load, { immediate: true });

const goBack = () => {
  // A profile opened from its address has no page before it.
  if (window.history.state?.back) router.back();
  else router.replace({ name: "chatsView" });
};

const reportPerson = ({ id, username, is_blocked }: Person) => {
  const { room } = route.query;
  report({
    type: "user",
    id,
    name: username,
    userId: id,
    isBlocked: is_blocked,
    roomId: typeof room === "string" ? room : undefined,
  });
};

const openChat = () => {
  roomStore.openDirectChat(props.id);
  router.push(openChatRoute());
};
</script>

<template>
  <main class="flex h-full w-full flex-col overflow-y-auto">
    <header class="flex items-center gap-4 p-4">
      <button
        type="button"
        aria-label="Back"
        class="touch-target flex cursor-pointer items-center justify-center rounded-full p-2 transition-colors hover:bg-neutral-border/50"
        @click="goBack"
      >
        <Icon icon="material-symbols:arrow-left-alt" class="size-6" />
      </button>
      <h1 class="text-2xl font-semibold">Profile</h1>
    </header>

    <div
      v-if="status !== 'ready'"
      role="status"
      class="flex flex-col items-center gap-4 px-6 py-24 text-sm text-neutral-500"
    >
      <p v-if="status === 'loading'">Loading profile...</p>
      <p v-else-if="status === 'missing'">This person could not be found.</p>
      <template v-else>
        <p>The profile could not be loaded.</p>
        <Button label="Try again" @click="load" />
      </template>
    </div>

    <section
      v-else-if="person"
      class="mx-auto mt-6 flex w-full max-w-md flex-col items-center px-6 pb-12"
    >
      <div class="size-48 shrink-0 overflow-hidden rounded-full bg-neutral-border">
        <AvatarImage :src="person.avatar" :alt="`avatar-${person.username}`" />
      </div>
      <h2 class="mt-5 max-w-full text-center text-2xl font-medium wrap-break-word">
        {{ person.username }}
      </h2>
      <p
        v-if="person.about"
        class="mt-2 max-w-full text-center text-sm whitespace-pre-line text-neutral-600 wrap-break-word"
      >
        {{ person.about }}
      </p>

      <div
        v-if="person.id !== auth.user?.user_id"
        class="mt-8 flex w-full flex-col gap-3"
      >
        <Button fluid @click="openChat">
          <Icon icon="ic:outline-chat" class="size-5" />
          <span>Chat</span>
        </Button>

        <Button
          v-if="person.is_contact"
          fluid
          variant="outlined"
          label="Remove from contacts"
          :disabled="busy"
          @click="remove"
        />
        <Button
          v-else
          fluid
          variant="outlined"
          label="Add to contacts"
          :disabled="busy"
          @click="add"
        />

        <Button
          v-if="person.is_blocked"
          fluid
          variant="text"
          label="Unblock"
          :disabled="busy"
          @click="unblock"
        />
        <Button
          v-else
          fluid
          variant="text"
          severity="danger"
          label="Block"
          :disabled="busy"
          @click="block"
        />
        <Button
          fluid
          variant="text"
          severity="danger"
          label="Report"
          @click="reportPerson(person)"
        />
      </div>
    </section>
  </main>
</template>
