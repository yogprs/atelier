<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { Icon } from "@iconify/vue";
import { Button, useToast } from "primevue";
import AvatarImage from "@/components/app/AvatarImage.vue";
import { getErrorReason } from "@/lib/apiClient";
import { getBlocked, unblockPerson } from "@/services/contacts/contactService";
import { useRelationStore, useRelationUpdates } from "@/stores/relation";
import type { Person } from "@/types/user";

const router = useRouter();
const toast = useToast();
const relations = useRelationStore();

const people = ref<Person[]>([]);
const status = ref<"loading" | "ready" | "failed">("loading");
/** Who is being unblocked right now. */
const busy = ref<string[]>([]);

const load = async (): Promise<void> => {
  if (status.value === "failed") status.value = "loading";
  try {
    people.value = await getBlocked();
    status.value = "ready";
  } catch (error) {
    console.error(error);
    status.value = "failed";
  }
};

onMounted(load);

useRelationUpdates(({ user_id, is_blocked }) => {
  if (is_blocked === false) {
    people.value = people.value.filter((person) => person.id !== user_id);
  } else if (is_blocked && !people.value.some(({ id }) => id === user_id)) {
    void load();
  }
});

const unblock = async ({ id }: Person): Promise<void> => {
  if (busy.value.includes(id)) return;
  busy.value.push(id);
  try {
    await unblockPerson(id);
    relations.publish({ user_id: id, is_blocked: false });
  } catch (error) {
    console.error(error);
    toast.add({
      severity: "error",
      summary: "Could not unblock.",
      detail: getErrorReason(error),
      life: 5000,
    });
  } finally {
    busy.value = busy.value.filter((other) => other !== id);
  }
};

const goBack = () => {
  // Opened from its address, this page has none before it.
  if (window.history.state?.back) router.back();
  else router.replace({ name: "chatsView" });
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
      <h1 class="text-2xl font-semibold">Blocked people</h1>
    </header>

    <div
      v-if="status !== 'ready' || !people.length"
      role="status"
      class="flex flex-col items-center gap-4 px-6 py-24 text-sm text-neutral-500"
    >
      <p v-if="status === 'loading'">Loading...</p>
      <template v-else-if="status === 'failed'">
        <p>The list could not be loaded.</p>
        <Button label="Try again" @click="load" />
      </template>
      <p v-else>You haven't blocked anyone.</p>
    </div>

    <ul v-else class="mx-auto w-full max-w-xl px-4 pb-12">
      <li
        v-for="person in people"
        :key="person.id"
        class="flex items-center gap-3 border-b border-neutral-300 py-3"
      >
        <RouterLink
          :to="{ name: 'personView', params: { id: person.id } }"
          class="flex min-w-0 flex-1 items-center gap-3 pointer-coarse:min-h-11"
        >
          <span
            class="size-10 shrink-0 overflow-hidden rounded-full bg-neutral-border"
          >
            <AvatarImage
              :src="person.avatar"
              :alt="`avatar-${person.username}`"
            />
          </span>
          <span class="truncate text-sm font-medium">
            {{ person.username }}
          </span>
        </RouterLink>
        <Button
          size="small"
          variant="outlined"
          label="Unblock"
          :aria-label="`Unblock ${person.username}`"
          :disabled="busy.includes(person.id)"
          @click="unblock(person)"
        />
      </li>
    </ul>
  </main>
</template>
