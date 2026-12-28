<script setup lang="ts">
import AvatarImage from "./AvatarImage.vue";
import MessageAttachments from "./chat/MessageAttachments.vue";
import type {
  CaseReport,
  ReportCaseDetail,
} from "@/services/reports/moderationService";
import { reasonLabel } from "@/services/reports/reportService";
import { formatDateTime } from "@/utils/dateFormat";

/** One report, with what its subject looked like at that moment. */
defineProps<{
  report: CaseReport;
  about: ReportCaseDetail;
}>();

const KINDS = { user: "Person", message: "One message", group: "Group" };
</script>

<template>
  <article
    class="rounded-xl border border-neutral-300 bg-neutral-white p-4 text-sm"
  >
    <header class="flex flex-wrap items-baseline justify-between gap-x-4">
      <h3 class="font-medium">{{ reasonLabel(report.reason) }}</h3>
      <time :datetime="report.created_at" class="text-xs text-neutral-500">
        {{ formatDateTime(report.created_at) }}
      </time>
    </header>
    <p class="mt-0.5 text-xs text-neutral-600 wrap-anywhere">
      {{ KINDS[report.target_type] }} · reported by
      {{ report.reporter?.username ?? "a deleted account" }}
    </p>

    <p v-if="report.note" class="mt-3 whitespace-pre-line wrap-anywhere">
      “{{ report.note }}”
    </p>

    <div
      v-if="
        report.name !== about.name ||
        report.avatar !== about.avatar ||
        report.about
      "
      class="mt-3 flex items-center gap-3 rounded-lg bg-neutral-bg p-3"
    >
      <span
        v-if="report.avatar !== about.avatar"
        class="size-10 shrink-0 overflow-hidden rounded-full bg-neutral-border"
      >
        <AvatarImage
          :src="report.avatar"
          alt="Picture when it was reported"
          :kind="about.target_type"
        />
      </span>
      <div class="min-w-0 wrap-anywhere">
        <p class="text-xs text-neutral-500">When it was reported</p>
        <p v-if="report.name !== about.name" class="font-medium">
          {{ report.name }}
        </p>
        <p v-if="report.about" class="whitespace-pre-line">
          {{ report.about }}
        </p>
      </div>
    </div>

    <ul v-if="report.messages.length" class="mt-3 flex flex-col gap-2">
      <li
        v-for="message in report.messages"
        :key="message.id"
        class="rounded-lg border border-neutral-border p-3"
      >
        <p class="text-xs text-neutral-500 wrap-anywhere">
          {{ message.sender?.username ?? "Deleted account" }} ·
          {{ formatDateTime(message.sent_at) }}
        </p>
        <MessageAttachments
          v-if="message.files.length"
          :attachments="message.files.map(({ url }) => url)"
          :type="message.message_type"
          :files="message.files"
          :own="false"
        />
        <p v-if="message.content" class="mt-1 whitespace-pre-line wrap-anywhere">
          {{ message.content }}
        </p>
      </li>
    </ul>
    <p v-else class="mt-3 text-xs text-neutral-500">
      {{
        report.resolved_at
          ? "No messages. Copies are deleted 90 days after the decision."
          : "There were no messages to copy."
      }}
    </p>
  </article>
</template>
