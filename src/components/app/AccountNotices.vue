<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { Button, Dialog } from "primevue";
import {
  getNotices,
  readNotice,
  type AccountNotice,
} from "@/services/reports/noticeService";
import { reasonInText } from "@/services/reports/reportService";
import { useWebSocketStore } from "@/stores/websocket";

const websocket = useWebSocketStore();

const notices = ref<AccountNotice[]>([]);
/** Not shown twice in a row when the server could not be told. */
const closed = new Set<string>();

const current = computed(() => notices.value.at(0));
/** Stays while the dialog closes. */
const reason = ref<string | null>(null);

watch(current, (notice) => {
  if (notice) reason.value = reasonInText(notice.reason);
});

const load = async (): Promise<void> => {
  try {
    const unread = await getNotices();
    notices.value = unread.filter(({ id }) => !closed.has(id));
  } catch (error) {
    // They are asked for again the next time.
    console.error(error);
  }
};

onMounted(load);
watch(() => [websocket.noticeCount, websocket.reconnectCount], load);

const close = async (): Promise<void> => {
  const notice = notices.value.shift();
  if (!notice) return;
  closed.add(notice.id);
  try {
    await readNotice(notice.id);
  } catch (error) {
    console.error(error);
  }
};
</script>

<template>
  <!-- Only the button closes it, so it is not missed. -->
  <Dialog
    :visible="!!current"
    modal
    header="You received a warning"
    :closable="false"
    :close-on-escape="false"
    :style="{ width: '440px' }"
    :pt="{
      root: 'bg-white! rounded-2xl! shadow-2xl! border border-neutral-100! text-black! max-w-[calc(100vw-2rem)]',
    }"
  >
    <p class="text-sm leading-relaxed">
      Something you sent was reported<template v-if="reason">
        for <strong>{{ reason }}</strong></template
      >, and we found that it breaks our rules. If it happens again, your
      account can be suspended.
    </p>

    <template #footer>
      <Button label="I understand" autofocus @click="close" />
    </template>
  </Dialog>
</template>
