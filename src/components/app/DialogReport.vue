<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from "vue";
import {
  Button,
  Checkbox,
  Dialog,
  RadioButton,
  Textarea,
  useToast,
} from "primevue";
import { useReport, type ReportTarget } from "@/composables/useReport";
import { getErrorReason } from "@/lib/apiClient";
import { blockPerson, getPerson } from "@/services/contacts/contactService";
import {
  MAX_REPORT_NOTE,
  REPORT_REASONS,
  reportErrorText,
  sendReport,
  type ReportReason,
} from "@/services/reports/reportService";
import { useRelationStore } from "@/stores/relation";
import { useRoomStore } from "@/stores/room";

const toast = useToast();
const relations = useRelationStore();
const roomStore = useRoomStore();
const { target } = useReport();

/** Stays while the dialog closes, so its texts do not change on the way out. */
const about = ref<ReportTarget | null>(null);
const reason = ref<ReportReason | null>(null);
const note = ref("");
const alsoBlock = ref(true);
const alsoLeave = ref(false);
const isBlocked = ref(false);
const sending = ref(false);
const error = ref("");

const visible = computed({
  get: () => target.value !== null,
  set: (isVisible) => {
    if (!isVisible && !sending.value) target.value = null;
  },
});

const texts = {
  user: "The last 5 messages from this person will be sent to our team. They won't be told.",
  message: "This message will be sent to our team. They won't be told.",
  group:
    "The last 5 messages in this group will be sent to our team. Nobody in the group will be told.",
};

const canBlock = computed(
  () => about.value?.type !== "group" && !isBlocked.value,
);
const canLeave = computed(
  () => about.value?.type === "group" && !about.value.isOwner,
);
const isComplete = computed(
  () =>
    reason.value !== null && (reason.value !== "other" || !!note.value.trim()),
);

const checkBlocked = async (asked: ReportTarget): Promise<void> => {
  if (asked.isBlocked !== undefined || !asked.userId) return;
  try {
    const person = await getPerson(asked.userId);
    if (about.value === asked) isBlocked.value = person?.is_blocked ?? false;
  } catch (reasonUnknown) {
    // Blocking someone twice changes nothing, so it can stay on offer.
    console.error(reasonUnknown);
  }
};

watch(target, (asked) => {
  if (!asked) return;
  about.value = asked;
  reason.value = null;
  note.value = "";
  alsoBlock.value = true;
  alsoLeave.value = false;
  isBlocked.value = asked.isBlocked ?? false;
  error.value = "";
  void checkBlocked(asked);
});

onUnmounted(() => {
  target.value = null;
});

/** Afterwards, because someone who left a group can no longer report it. */
const followUp = async (reported: ReportTarget): Promise<void> => {
  let failure = "";
  try {
    if (reported.userId && canBlock.value && alsoBlock.value) {
      failure = `${reported.name} could not be blocked.`;
      await blockPerson(reported.userId);
      relations.publish({ user_id: reported.userId, is_blocked: true });
    } else if (canLeave.value && alsoLeave.value) {
      failure = "You could not leave the group.";
      await roomStore.leaveGroup(reported.id);
    }
  } catch (cause) {
    console.error(cause);
    toast.add({
      severity: "warn",
      summary: failure,
      detail: getErrorReason(cause),
      life: 8000,
    });
  }
};

const send = async (): Promise<void> => {
  const reported = about.value;
  // Every request counts as a report of its own.
  if (!reported || !reason.value || !isComplete.value || sending.value) return;

  sending.value = true;
  error.value = "";
  try {
    await sendReport({
      target_type: reported.type,
      target_id: reported.id,
      room_id: reported.roomId,
      reason: reason.value,
      note: note.value.trim(),
    });
    toast.add({
      severity: "success",
      summary: "Thanks. We received your report.",
      life: 5000,
    });
    await followUp(reported);
    target.value = null;
  } catch (cause) {
    console.error(cause);
    error.value = reportErrorText(cause, reported.type);
  } finally {
    sending.value = false;
  }
};
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    :header="
      about?.type === 'group' ? 'Report this group?' : `Report ${about?.name}?`
    "
    :closable="!sending"
    :close-on-escape="!sending"
    :style="{ width: '440px' }"
    :pt="{
      root: 'bg-white! rounded-2xl! shadow-2xl! border border-neutral-100! text-black! max-w-[calc(100vw-2rem)]',
      title: 'wrap-anywhere',
    }"
  >
    <form id="report" class="flex flex-col gap-5" @submit.prevent="send">
      <fieldset class="flex flex-col gap-3" :disabled="sending">
        <legend class="mb-3 text-sm font-medium text-neutral-700">
          What is wrong?
        </legend>
        <div
          v-for="{ value, label } in REPORT_REASONS"
          :key="value"
          class="flex items-center gap-3"
        >
          <RadioButton
            v-model="reason"
            :input-id="`reason-${value}`"
            name="reason"
            :value="value"
          />
          <label :for="`reason-${value}`" class="flex-1 cursor-pointer text-sm">
            {{ label }}
          </label>
        </div>
      </fieldset>

      <div class="flex flex-col gap-1.5">
        <label for="report-note" class="text-sm font-medium text-neutral-700">
          {{ reason === "other" ? "Tell us what is wrong" : "Note (optional)" }}
        </label>
        <Textarea
          id="report-note"
          v-model="note"
          rows="3"
          :maxlength="MAX_REPORT_NOTE"
          :disabled="sending"
          class="w-full resize-none"
        />
      </div>

      <div v-if="canBlock" class="flex items-center gap-3">
        <Checkbox
          v-model="alsoBlock"
          input-id="also-block"
          binary
          :disabled="sending"
        />
        <label for="also-block" class="cursor-pointer text-sm wrap-anywhere">
          Also block {{ about?.name }}
        </label>
      </div>
      <div v-else-if="canLeave" class="flex items-center gap-3">
        <Checkbox
          v-model="alsoLeave"
          input-id="also-leave"
          binary
          :disabled="sending"
        />
        <label for="also-leave" class="cursor-pointer text-sm">
          Also leave this group
        </label>
      </div>

      <p v-if="about" class="text-sm text-neutral-600">
        {{ texts[about.type] }}
      </p>
      <p v-if="error" role="alert" class="text-sm text-red-600">{{ error }}</p>
    </form>

    <template #footer>
      <Button
        label="Cancel"
        text
        severity="secondary"
        class="text-neutral-600!"
        :disabled="sending"
        @click="visible = false"
      />
      <Button
        type="submit"
        form="report"
        label="Report"
        severity="danger"
        :disabled="!isComplete"
        :loading="sending"
      />
    </template>
  </Dialog>
</template>
