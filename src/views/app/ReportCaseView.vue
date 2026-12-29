<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { Icon } from "@iconify/vue";
import { Button, useToast } from "primevue";
import AvatarImage from "@/components/app/AvatarImage.vue";
import CaseReportItem from "@/components/app/CaseReportItem.vue";
import DialogDecision from "@/components/app/DialogDecision.vue";
import { ApiError } from "@/lib/apiClient";
import {
  getCase,
  type CaseType,
  type DecisionAction,
  type ReportCaseDetail,
} from "@/services/reports/moderationService";
import { reasonLabel } from "@/services/reports/reportService";
import { formatDateTime } from "@/utils/dateFormat";

const props = defineProps<{ type: CaseType; id: string }>();

const router = useRouter();
const toast = useToast();

const detail = ref<ReportCaseDetail | null>(null);
const state = ref<"loading" | "ready" | "failed">("loading");
const action = ref<DecisionAction | null>(null);

const openList = () => router.replace({ name: "reportsView" });

const load = async (): Promise<void> => {
  const { type, id } = props;
  const isCurrent = () => type === props.type && id === props.id;
  try {
    const found = await getCase(type, id);
    if (!isCurrent()) return;
    detail.value = found;
    state.value = "ready";
  } catch (error) {
    console.error(error);
    if (!isCurrent()) return;
    // Gone, or this is not for the user anymore. The list finds out which.
    if (error instanceof ApiError && [400, 404].includes(error.status)) {
      openList();
      return;
    }
    // After a decision, what is there would be out of date.
    state.value = "failed";
  }
};

watch(
  () => [props.type, props.id],
  () => {
    detail.value = null;
    state.value = "loading";
    action.value = null;
    void load();
  },
  { immediate: true },
);

const retry = () => {
  state.value = "loading";
  void load();
};

const open = computed(
  () => detail.value?.reports.filter((report) => !report.resolved_at) ?? [],
);
const decided = computed(
  () => detail.value?.reports.filter((report) => report.resolved_at) ?? [],
);

const standing = computed(() => {
  const { account, group } = detail.value ?? {};
  if (account?.status === "closed") return "Account closed";
  if (account?.status === "suspended") {
    return account.suspended_until
      ? `Suspended until ${formatDateTime(account.suspended_until)}`
      : "Suspended";
  }
  if (group && !group.exists) return "Group deleted";
  return null;
});

const BUTTONS: Record<DecisionAction, string> = {
  dismiss: "Dismiss",
  warn: "Warn",
  suspend: "Suspend",
  close: "Close account",
  restore: "Restore account",
  delete_group: "Delete group",
};

/** What the server accepts for this person or group right now. */
const choices = computed<DecisionAction[]>(() => {
  const { account, group } = detail.value ?? {};
  const list: DecisionAction[] = open.value.length ? ["dismiss"] : [];
  if (group?.exists) list.push("delete_group");
  if (account && !account.is_staff && account.status !== "closed") {
    list.push("warn", "suspend", "close");
  }
  if (account && account.status !== "active") list.push("restore");
  return list;
});

const isHarmless = (choice: DecisionAction) =>
  choice === "dismiss" || choice === "restore";

const HISTORY: Record<DecisionAction, string> = {
  dismiss: "Dismissed",
  warn: "Warned",
  suspend: "Suspended",
  close: "Account closed",
  restore: "Account restored",
  delete_group: "Group deleted",
};

const onSaved = () => {
  toast.add({ severity: "success", summary: "Decision saved.", life: 3000 });
  void load();
};

const onOutdated = (error: ApiError) => {
  if (error.status === 404) {
    openList();
    return;
  }
  toast.add({ severity: "warn", summary: error.message, life: 8000 });
  void load();
};

const goBack = () => {
  // Opened from its address, this page has none before it.
  if (window.history.state?.back) router.back();
  else openList();
};
</script>

<template>
  <main class="flex h-full w-full flex-col overflow-y-auto">
    <header class="mx-auto flex w-full max-w-3xl items-center gap-4 px-2 py-4">
      <button
        type="button"
        aria-label="Back"
        class="touch-target flex cursor-pointer items-center justify-center rounded-full p-2 transition-colors hover:bg-neutral-border/50"
        @click="goBack"
      >
        <Icon icon="material-symbols:arrow-left-alt" class="size-6" />
      </button>
      <h1 class="text-2xl font-semibold">Report</h1>
    </header>

    <div
      v-if="state !== 'ready' || !detail"
      role="status"
      class="flex flex-col items-center gap-4 px-6 py-24 text-sm text-neutral-500"
    >
      <p v-if="state === 'loading'">Loading...</p>
      <template v-else>
        <p>The report could not be loaded.</p>
        <Button label="Try again" @click="retry" />
      </template>
    </div>

    <div v-else class="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pb-12">
      <section class="flex flex-wrap items-center gap-4">
        <span
          class="size-16 shrink-0 overflow-hidden rounded-full bg-neutral-border"
        >
          <AvatarImage
            :src="detail.avatar"
            :alt="`avatar-${detail.name}`"
            :kind="detail.target_type"
          />
        </span>
        <div class="min-w-0 flex-1">
          <h2 class="text-xl font-medium wrap-anywhere">{{ detail.name }}</h2>
          <p class="text-sm text-neutral-600">
            {{ detail.target_type === "group" ? "Group" : "Person" }}
            <template v-if="detail.account?.is_staff"> · on the staff</template>
            <template v-if="detail.group?.exists">
              ·
              <RouterLink
                v-if="detail.group.owner"
                :to="{
                  name: 'reportCaseView',
                  params: { type: 'user', id: detail.group.owner.id },
                }"
                class="text-primary-base underline wrap-anywhere pointer-coarse:inline-block pointer-coarse:py-3"
                >owned by {{ detail.group.owner.username }}</RouterLink
              >
              <template v-else>nobody owns it</template>
            </template>
          </p>
          <p v-if="standing" class="text-sm font-medium text-red-600">
            {{ standing }}
          </p>
        </div>
      </section>

      <section v-if="choices.length" class="flex flex-wrap gap-2">
        <Button
          v-for="choice in choices"
          :key="choice"
          size="small"
          variant="outlined"
          :severity="isHarmless(choice) ? undefined : 'danger'"
          :label="BUTTONS[choice]"
          @click="action = choice"
        />
      </section>
      <p v-if="detail.account?.is_staff" class="text-sm text-neutral-600">
        Nobody on the staff can be warned, suspended or closed. Their role has
        to be taken away first.
      </p>

      <section class="flex flex-col gap-3">
        <h2 class="text-lg font-medium">Open reports ({{ open.length }})</h2>
        <p v-if="!open.length" class="text-sm text-neutral-500">
          Everything was decided.
        </p>
        <CaseReportItem
          v-for="report in open"
          :key="report.id"
          :report="report"
          :about="detail"
        />
      </section>

      <section v-if="detail.actions.length" class="flex flex-col gap-3">
        <h2 class="text-lg font-medium">Decisions</h2>
        <ol class="flex flex-col gap-3">
          <li
            v-for="(decision, index) in detail.actions"
            :key="index"
            class="border-l-2 border-neutral-300 pl-3 text-sm wrap-anywhere"
          >
            <p>
              <span class="font-medium">{{ HISTORY[decision.action] }}</span>
              <template v-if="decision.until">
                until {{ formatDateTime(decision.until) }}
              </template>
              <template v-if="decision.reason">
                · {{ reasonLabel(decision.reason) }}
              </template>
            </p>
            <p class="text-xs text-neutral-500">
              {{ decision.staff }} · {{ formatDateTime(decision.created_at) }}
            </p>
            <p v-if="decision.note" class="mt-1 whitespace-pre-line">
              {{ decision.note }}
            </p>
          </li>
        </ol>
      </section>

      <section v-if="decided.length" class="flex flex-col gap-3">
        <h2 class="text-lg font-medium">
          Decided reports ({{ decided.length }})
        </h2>
        <CaseReportItem
          v-for="report in decided"
          :key="report.id"
          :report="report"
          :about="detail"
        />
      </section>

      <DialogDecision
        v-model:action="action"
        :about="detail"
        :report-ids="open.map(({ id }) => id)"
        @saved="onSaved"
        @outdated="onOutdated"
      />
    </div>
  </main>
</template>
