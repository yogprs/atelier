<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Button, Dialog, Textarea } from "primevue";
import { useBackCloses } from "@/composables/useBackCloses";
import { ApiError, getErrorReason } from "@/lib/apiClient";
import {
  decide,
  SUSPENSION_DAYS,
  type DecisionAction,
  type ReportCaseDetail,
} from "@/services/reports/moderationService";
import {
  MAX_REPORT_NOTE,
  REPORT_REASONS,
  type ReportReason,
} from "@/services/reports/reportService";

/** Explains a decision about a person or a group, and carries it out. */
const props = defineProps<{
  about: ReportCaseDetail;
  /** Reports on the screen that are not decided yet. */
  reportIds: string[];
}>();

const action = defineModel<DecisionAction | null>("action", { required: true });

const emit = defineEmits<{
  (e: "saved"): void;
  /** Someone else changed it, or it is gone. */
  (e: "outdated", error: ApiError): void;
}>();

/** Stays while the dialog closes. */
const shown = ref<DecisionAction>("dismiss");
const reason = ref<ReportReason | "">("");
const days = ref<(typeof SUSPENSION_DAYS)[number]>(7);
const note = ref("");
const saving = ref(false);
const error = ref("");

const visible = computed({
  get: () => action.value !== null,
  set: (isVisible) => {
    if (!isVisible && !saving.value) action.value = null;
  },
});

useBackCloses(visible);

const inDays = (count: number) => (count === 1 ? "1 day" : `${count} days`);

const texts = computed(() => {
  const { name } = props.about;
  const count = props.reportIds.length;
  const reports = count === 1 ? "1 report" : `${count} reports`;
  return {
    dismiss: {
      title: `Dismiss ${reports}?`,
      effect: "The reports are closed, and nothing else happens.",
      button: "Dismiss",
    },
    warn: {
      title: `Warn ${name}?`,
      effect: "They see a warning with the reason, until they have read it.",
      button: "Send warning",
    },
    suspend: {
      title: `Suspend ${name}?`,
      effect:
        "They are signed out on every device, and cannot sign in until the time is over. They are told the reason.",
      button: `Suspend for ${inDays(days.value)}`,
    },
    close: {
      title: `Close the account of ${name}?`,
      effect:
        "They are signed out on every device, and cannot sign in anymore. Their groups go to another admin. They are told the reason.",
      button: "Close account",
    },
    restore: {
      title: `Restore the account of ${name}?`,
      effect: "They can sign in again.",
      button: "Restore account",
    },
    delete_group: {
      title: `Delete ${name}?`,
      effect:
        "The group and its messages are deleted for every member. This cannot be undone.",
      button: "Delete group",
    },
  }[shown.value];
});

const needsReason = computed(() =>
  ["warn", "suspend", "close"].includes(shown.value),
);
const isHarmless = computed(() => ["dismiss", "restore"].includes(shown.value));

watch(action, (next) => {
  if (!next) return;
  shown.value = next;
  note.value = "";
  days.value = 7;
  error.value = "";
  // Only when everyone gave the same one, otherwise the staff has to choose.
  const given = new Set(
    props.about.reports
      .filter(({ id }) => props.reportIds.includes(id))
      .map((report) => report.reason),
  );
  reason.value = given.size === 1 ? [...given][0] : "";
});

const save = async (): Promise<void> => {
  if (saving.value || (needsReason.value && !reason.value)) return;

  saving.value = true;
  error.value = "";
  try {
    await decide(props.about.target_type, props.about.target_id, {
      action: shown.value,
      reason: needsReason.value && reason.value ? reason.value : undefined,
      days: shown.value === "suspend" ? days.value : undefined,
      note: note.value.trim(),
      report_ids: props.reportIds,
    });
    action.value = null;
    emit("saved");
  } catch (cause) {
    console.error(cause);
    if (cause instanceof ApiError && [404, 409].includes(cause.status)) {
      action.value = null;
      emit("outdated", cause);
    } else {
      error.value = getErrorReason(cause);
    }
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    :header="texts.title"
    :closable="!saving"
    :close-on-escape="!saving"
    :style="{ width: '440px' }"
    :pt="{
      root: 'bg-white! rounded-2xl! shadow-2xl! border border-neutral-100! text-black! max-w-[calc(100vw-2rem)]',
      title: 'wrap-anywhere',
      header: 'gap-2',
    }"
  >
    <form id="decision" class="flex flex-col gap-5" @submit.prevent="save">
      <p class="text-sm text-neutral-600">{{ texts.effect }}</p>

      <div v-if="needsReason" class="flex flex-col gap-1.5">
        <label
          for="decision-reason"
          class="text-sm font-medium text-neutral-700"
        >
          Reason
        </label>
        <select
          id="decision-reason"
          v-model="reason"
          required
          :disabled="saving"
          class="rounded-lg border border-neutral-300 bg-white p-2.5 text-sm"
        >
          <option value="" disabled>Choose a reason</option>
          <option
            v-for="{ value, label } in REPORT_REASONS"
            :key="value"
            :value="value"
          >
            {{ label }}
          </option>
        </select>
      </div>

      <fieldset
        v-if="shown === 'suspend'"
        :disabled="saving"
        class="flex flex-wrap gap-x-6 gap-y-2"
      >
        <legend class="mb-1.5 text-sm font-medium text-neutral-700">
          How long
        </legend>
        <label
          v-for="count in SUSPENSION_DAYS"
          :key="count"
          class="flex cursor-pointer items-center gap-2 text-sm pointer-coarse:min-h-11"
        >
          <input
            v-model="days"
            type="radio"
            name="days"
            :value="count"
            class="accent-primary-base"
          />
          {{ inDays(count) }}
        </label>
      </fieldset>

      <div class="flex flex-col gap-1.5">
        <label for="decision-note" class="text-sm font-medium text-neutral-700">
          Note (only the staff sees it)
        </label>
        <Textarea
          id="decision-note"
          v-model="note"
          rows="3"
          :maxlength="MAX_REPORT_NOTE"
          :disabled="saving"
          class="w-full resize-none"
        />
      </div>

      <p v-if="error" role="alert" class="text-sm text-red-600">{{ error }}</p>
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
        form="decision"
        :label="texts.button"
        :severity="isHarmless ? undefined : 'danger'"
        :disabled="needsReason && !reason"
        :loading="saving"
      />
    </template>
  </Dialog>
</template>
