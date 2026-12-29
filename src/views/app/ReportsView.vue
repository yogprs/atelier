<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Button } from "primevue";
import AvatarImage from "@/components/app/AvatarImage.vue";
import { ApiError } from "@/lib/apiClient";
import {
  CASES_PER_PAGE,
  getCases,
  type CaseStatus,
  type ReportCase,
} from "@/services/reports/moderationService";
import { reasonLabel } from "@/services/reports/reportService";
import { useProfileStore } from "@/stores/profile";
import { formatListDate } from "@/utils/dateFormat";

const route = useRoute();
const router = useRouter();
const own = useProfileStore();

const cases = ref<ReportCase[]>([]);
const state = ref<"loading" | "ready" | "failed">("loading");

const status = computed<CaseStatus>(() =>
  route.query.status === "done" ? "done" : "open",
);
const page = computed(() =>
  Math.max(1, Math.floor(Number(route.query.page)) || 1),
);

const tabs: { status: CaseStatus; label: string }[] = [
  { status: "open", label: "Open" },
  { status: "done", label: "Done" },
];

const load = async (): Promise<void> => {
  const asked = [status.value, page.value] as const;
  const isCurrent = () => asked[0] === status.value && asked[1] === page.value;

  state.value = "loading";
  try {
    const found = await getCases(...asked);
    if (!isCurrent()) return;
    cases.value = found;
    state.value = "ready";
  } catch (error) {
    console.error(error);
    // The role was taken away.
    if (error instanceof ApiError && error.status === 404) {
      own.load().catch(console.error);
      router.replace({ name: "chatsView" });
      return;
    }
    if (isCurrent()) state.value = "failed";
  }
};

watch(
  [status, page],
  () => {
    // Leaving the page changes the address too.
    if (route.name === "reportsView") void load();
  },
  { immediate: true },
);

const openPage = (next: number) =>
  router.push({ query: { status: status.value, page: next } });

const people = (count: number) =>
  count === 1 ? "1 person" : `${count} people`;
</script>

<template>
  <main class="flex h-full w-full flex-col overflow-y-auto">
    <div class="mx-auto w-full max-w-3xl px-4 pb-12">
      <h1 class="py-4 text-2xl font-semibold">Reports</h1>

      <nav class="mb-4 flex gap-2 border-b border-neutral-300">
        <RouterLink
          v-for="tab in tabs"
          :key="tab.status"
          :to="{ name: 'reportsView', query: { status: tab.status } }"
          :aria-current="tab.status === status ? 'page' : undefined"
          class="-mb-px border-b-2 px-4 py-2 pointer-coarse:py-3 text-sm font-medium"
          :class="
            tab.status === status
              ? 'border-primary-base text-primary-base'
              : 'border-transparent text-neutral-500 hover:text-black'
          "
        >
          {{ tab.label }}
        </RouterLink>
      </nav>

      <div
        v-if="state !== 'ready' || !cases.length"
        role="status"
        class="flex flex-col items-center gap-4 py-24 text-sm text-neutral-500"
      >
        <p v-if="state === 'loading'">Loading reports...</p>
        <template v-else-if="state === 'failed'">
          <p>The reports could not be loaded.</p>
          <Button label="Try again" @click="load" />
        </template>
        <p v-else-if="page > 1">There is nothing more.</p>
        <p v-else-if="status === 'open'">No open reports.</p>
        <p v-else>Nothing was decided yet.</p>
      </div>

      <ul v-else>
        <li
          v-for="item in cases"
          :key="item.target_type + item.target_id"
          class="border-b border-neutral-300"
        >
          <RouterLink
            :to="{
              name: 'reportCaseView',
              params: { type: item.target_type, id: item.target_id },
            }"
            class="flex items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-neutral-border/50"
          >
            <span
              class="size-11 shrink-0 overflow-hidden rounded-full bg-neutral-border"
            >
              <AvatarImage
                :src="item.avatar"
                :alt="`avatar-${item.name}`"
                :kind="item.target_type"
              />
            </span>
            <span class="min-w-0 flex-1">
              <span class="flex items-center gap-2">
                <span class="truncate text-sm font-medium">
                  {{ item.name }}
                </span>
                <span
                  v-if="item.is_urgent"
                  class="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700"
                >
                  Urgent
                </span>
              </span>
              <span class="mt-0.5 block text-xs text-neutral-600">
                {{ item.target_type === "group" ? "Group" : "Person" }} ·
                {{ people(item.reporters) }} ·
                {{ item.reasons.map(reasonLabel).join(", ") }}
              </span>
            </span>
            <span class="shrink-0 self-start pt-0.5 text-xs text-neutral-500">
              {{ formatListDate(item.latest_at) }}
            </span>
          </RouterLink>
        </li>
      </ul>

      <div
        v-if="state === 'ready' && (page > 1 || cases.length === CASES_PER_PAGE)"
        class="mt-4 flex items-center justify-between gap-4"
      >
        <Button
          size="small"
          variant="outlined"
          label="Previous"
          :disabled="page === 1"
          @click="openPage(page - 1)"
        />
        <span class="text-sm text-neutral-500">Page {{ page }}</span>
        <Button
          size="small"
          variant="outlined"
          label="Next"
          :disabled="cases.length < CASES_PER_PAGE"
          @click="openPage(page + 1)"
        />
      </div>
    </div>
  </main>
</template>
