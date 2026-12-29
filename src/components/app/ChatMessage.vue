<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import type {
  ChatMessageProps,
  Message,
  MessageType,
} from "@/types/chatMessage";
import apiClient from "@/lib/apiClient";
import type { RoomMessage } from "@/types/room";
import type { MessageAck, MessageEdit } from "@/types/websocket";
import { formatDay, formatTime } from "@/utils/dateFormat";
import { useAuthStore } from "@/stores/auth";
import type { ApiResponse } from "@/types/general";
import {
  Button,
  InputGroup,
  InputText,
  ProgressSpinner,
  useToast,
} from "primevue";
import dayjs from "dayjs";
import { Icon } from "@iconify/vue";
import { useWebSocketStore } from "@/stores/websocket";
import { Form } from "@primevue/forms";
import type { CheckDirect } from "@/types/direct";
import { useEscape } from "@/composables/useEscape";
import { useReport } from "@/composables/useReport";
import { useOutboxStore } from "@/stores/outbox";
import {
  DOCUMENT_TYPES,
  MAX_FILE_SIZE,
  MAX_FILES,
  PHOTO_TYPES,
} from "@/services/upload/uploadService";
import MessageAttachments from "./chat/MessageAttachments.vue";

const toast = useToast();
const auth = useAuthStore();
const outbox = useOutboxStore();
const websocket = useWebSocketStore();

const props = defineProps<ChatMessageProps>();
const roomId = ref<string | null>(props.idRoom || null);
const pageLimit = ref<number>(40);
/** Messages stored on the server, oldest first. */
const messages = ref<Message[]>([]);
/** True once the newest page has been loaded. */
const isLoaded = ref<boolean>(false);

/** Stored messages, followed by the ones still being sent from this chat. */
const visibleMessages = computed<Message[]>(() => {
  const storedIds = new Set(messages.value.map((m) => m.client_message_id));
  return [
    ...messages.value,
    ...outbox.items.filter(
      (m) =>
        m.conversation === props.conversation &&
        !storedIds.has(m.client_message_id),
    ),
  ];
});
const nextCursor = ref<string | null>();
const hasMore = ref<boolean>(false);
const selectedMessageIds = ref<string[]>();
const scrollMessage = ref<any>(null);
// Kept per chat, so text typed for one person never shows up in another chat.
const messageModel = computed<string | null>({
  get: () => outbox.drafts[props.conversation] ?? "",
  set: (text) => outbox.setDraft(props.conversation, text ?? ""),
});
const lastProcessedTriggerRef = ref<number>(websocket.triggerUpdate);
const loadingMore = ref<boolean>(false);
const showScrollToBottom = ref<boolean>(false);
// Kept per chat, like the text.
const pendingImages = computed<File[]>({
  get: () => outbox.draftFiles[props.conversation]?.images ?? [],
  set: (images) =>
    outbox.setDraftFiles(props.conversation, {
      images,
      documents: pendingFiles.value,
    }),
});
const pendingFiles = computed<File[]>({
  get: () => outbox.draftFiles[props.conversation]?.documents ?? [],
  set: (documents) =>
    outbox.setDraftFiles(props.conversation, {
      images: pendingImages.value,
      documents,
    }),
});
const visibleAttachment = ref<boolean>(false);
const attachmentButtonRef = ref<any>(null);
const imageInput = ref<HTMLInputElement | null>(null);
const documentInput = ref<HTMLInputElement | null>(null);

const menuPosition = ref({
  top: 0,
  left: 0,
});
const items = ref<
  {
    label: string;
    icon?: string;
    action?: () => void;
  }[]
>();

let isAtBottom = true;

const handleScroll = async (event: Event) => {
  const el = event.target as HTMLElement;

  const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;

  isAtBottom = distanceFromBottom < 5;

  showScrollToBottom.value = distanceFromBottom > 150;

  // load pesan lama
  if (
    el.scrollTop <= 20 &&
    hasMore.value &&
    nextCursor.value &&
    !loadingMore.value
  ) {
    await loadOlderMessages();
  }
};

const toggleMessageSelection = (messageId: string) => {
  selectedMessageIds.value = selectedMessageIds.value?.includes(messageId)
    ? selectedMessageIds.value.filter((id) => id !== messageId)
    : [...(selectedMessageIds.value ?? []), messageId];
};

const showingDate = (
  allTimestamp: string[],
  thisTimestamp: string,
  index: number,
) => {
  const currentDate = dayjs(thisTimestamp).format("YYYY-MM-DD");
  const previousDate =
    index > 0 ? dayjs(allTimestamp[index - 1]).format("YYYY-MM-DD") : null;
  return currentDate !== previousDate;
};

const openImagePicker = () => {
  imageInput.value?.click();
};

const openDocumentPicker = () => {
  documentInput.value?.click();
};

const pendingImagePreviews = ref<string[]>(
  pendingImages.value.map((f) => URL.createObjectURL(f)),
);

/** The chosen files that can still be added to the message. */
const acceptFiles = (
  files: FileList,
  types: string[],
  typeHint: string,
): File[] => {
  // The file picker can be switched to "all files".
  const allowed = Array.from(files).filter((f) => types.includes(f.type));
  const small = allowed.filter((f) => f.size <= MAX_FILE_SIZE);
  const space =
    MAX_FILES - pendingImages.value.length - pendingFiles.value.length;

  if (allowed.length < files.length) {
    toast.add({ severity: "warn", summary: typeHint, life: 5000 });
  }
  if (small.length < allowed.length) {
    toast.add({
      severity: "warn",
      summary: `Files can be up to ${MAX_FILE_SIZE / 1024 / 1024} MB each.`,
      life: 5000,
    });
  }
  if (small.length > space) {
    toast.add({
      severity: "warn",
      summary: `A message can have up to ${MAX_FILES} files.`,
      life: 5000,
    });
  }
  return small.slice(0, space);
};

const onSelectImages = (event: Event) => {
  const input = event.target as HTMLInputElement;

  if (!input.files) return;

  const newFiles = acceptFiles(
    input.files,
    PHOTO_TYPES,
    "Photos can only be JPEG, PNG, GIF, or WebP.",
  );

  // Append to existing pending (tidak replace)
  pendingImages.value = [...pendingImages.value, ...newFiles];

  // Generate preview URL
  const newPreviews = newFiles.map((f) => URL.createObjectURL(f));
  pendingImagePreviews.value = [...pendingImagePreviews.value, ...newPreviews];

  input.value = "";
};

const onSelectDocuments = (event: Event) => {
  const input = event.target as HTMLInputElement;

  if (!input.files) return;

  const newFiles = acceptFiles(
    input.files,
    DOCUMENT_TYPES,
    "Documents can only be PDF files.",
  );

  // Append to existing pending (tidak replace)
  pendingFiles.value = [...pendingFiles.value, ...newFiles];

  input.value = "";
};

const removePendingImage = (index: number) => {
  URL.revokeObjectURL(pendingImagePreviews.value[index]);
  pendingImages.value = pendingImages.value.filter((_, i) => i !== index);
  pendingImagePreviews.value = pendingImagePreviews.value.filter(
    (_, i) => i !== index,
  );
};

const removePendingFile = (index: number) => {
  pendingFiles.value = pendingFiles.value.filter((_, i) => i !== index);
};

const releasePreviews = () => {
  pendingImagePreviews.value.forEach((url) => URL.revokeObjectURL(url));
  pendingImagePreviews.value = [];
};

const clearAllPending = () => {
  releasePreviews();
  outbox.setDraftFiles(props.conversation, { images: [], documents: [] });
};

const toggleAttachment = (event: MouseEvent) => {
  event.preventDefault();
  event.stopPropagation();

  const el = attachmentButtonRef.value?.$el ?? attachmentButtonRef.value;

  if (!el) return;

  const rect = el.getBoundingClientRect();

  menuPosition.value = {
    top: rect.top - 115,
    left: Math.max(8, rect.left - 50),
  };

  items.value = [
    {
      label: "Document",
      icon: "mdi:file-outline",
      action: openDocumentPicker,
    },
    {
      label: "Photos",
      icon: "material-symbols:perm-media-rounded",
      action: openImagePicker,
    },
  ];
  visibleAttachment.value = !visibleAttachment.value;
};

const { report } = useReport();

/** The message with an open menu, and where the menu is. */
const messageMenu = ref<{ message: Message; x: number; y: number } | null>(
  null,
);

const closeMessageMenu = () => {
  messageMenu.value = null;
};

useEscape(() => messageMenu.value !== null, closeMessageMenu);

/** What someone else wrote. The sender is unknown once their account is gone. */
const canReport = (message: Message) =>
  message.message_type !== "system" &&
  !!message.sender_id &&
  message.sender_id !== auth.user?.user_id;

const openMessageMenu = (event: MouseEvent, message: Message) => {
  if (!canReport(message)) {
    toggleMessageSelection(message.id);
    return;
  }
  // At the button, which can be pressed with the keyboard, or at the right click.
  const button = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const isClick = event.type === "click";
  const x = isClick ? button.left : event.clientX;
  const y = isClick ? button.bottom : event.clientY;
  // Inside of the screen, with the size of the menu below.
  messageMenu.value = {
    message,
    x: Math.max(8, Math.min(x, window.innerWidth - 176)),
    y: Math.min(y, window.innerHeight - 64),
  };
};

const reportMessage = () => {
  const message = messageMenu.value?.message;
  closeMessageMenu();
  if (!message) return;
  report({
    type: "message",
    id: message.id,
    name: message.sender_name,
    userId: message.sender_id,
  });
};

const handleSendMessage = () => {
  const content = messageModel.value ?? "";
  const files = [...pendingImages.value, ...pendingFiles.value];
  if (!content.trim() && files.length === 0) return;

  outbox.send({
    conversation: props.conversation,
    roomId: roomId.value,
    targetUserId: props.idUser,
    senderId: auth.user?.user_id ?? "",
    senderName: auth.user?.username ?? "",
    content: files.length > 0 ? content.trim() : content,
    files,
  });
  messageModel.value = "";
  clearAllPending();
  scrollToDown();
};

const scrollToDown = async (behavior: ScrollBehavior = "smooth") => {
  await nextTick();

  if (!scrollMessage.value) return;

  scrollMessage.value.scrollTo({
    top: scrollMessage.value.scrollHeight,
    behavior,
  });

  showScrollToBottom.value = false;
};

const loadOlderMessages = async () => {
  if (!roomId.value || !nextCursor.value) return;

  loadingMore.value = true;

  try {
    const response = await apiClient.get<ApiResponse<RoomMessage>>(
      `/message/${roomId.value}?limit=${pageLimit.value}&next_cursor=${encodeURIComponent(nextCursor.value)}`,
    );

    const olderMessages = response.data?.messages?.reverse() ?? [];

    nextCursor.value = response.data?.next_cursor;
    hasMore.value = response.data?.has_more ?? false;

    const el = scrollMessage.value;
    const previousHeight = el.scrollHeight;

    messages.value = [...olderMessages, ...messages.value];

    await nextTick();

    el.scrollTop += el.scrollHeight - previousHeight;
  } catch (error) {
    console.error(error);
  } finally {
    loadingMore.value = false;
  }
};

/** Add a stored message at its place in time, replacing an older copy. */
const insertMessage = (message: Message) => {
  const others = messages.value.filter((m) => m.id !== message.id);
  const time = Date.parse(message.timestamp);
  let index = others.length;
  while (index > 0 && Date.parse(others[index - 1].timestamp) > time) index--;
  others.splice(index, 0, message);
  messages.value = others;
};

/**
 * Load the newest page and merge it into the chat. Loaded history, the scroll
 * position, and messages that arrived in the meantime are kept.
 */
const syncMessages = async () => {
  const room = roomId.value;
  if (!room) return;

  try {
    const response = await apiClient.get<ApiResponse<RoomMessage>>(
      `/message/${room}?limit=${pageLimit.value}`,
    );

    const latest = [...(response.data?.messages ?? [])].reverse();
    const latestIds = new Set(latest.map((m) => m.id));
    const newest = Date.parse(latest.at(-1)?.timestamp ?? "") || 0;
    const current = messages.value;
    const others = current.filter((m) => !latestIds.has(m.id));
    const arrived = others.filter((m) => Date.parse(m.timestamp) > newest);

    let history: Message[] = [];
    if (isLoaded.value && current.some((m) => latestIds.has(m.id))) {
      history = others.filter((m) => !arrived.includes(m));
    } else {
      // The first load, or more than a page was missed. Older pages are loaded
      // from here.
      nextCursor.value = response.data?.next_cursor;
      hasMore.value = response.data?.has_more ?? false;
    }

    const el = scrollMessage.value;
    const wasAtBottom =
      !el || el.scrollHeight - el.scrollTop - el.clientHeight < 100;

    // Scrolling down from the top would load the older page as well.
    const behavior = isLoaded.value ? "smooth" : "instant";

    messages.value = [...history, ...latest, ...arrived];
    isLoaded.value = true;

    if (wasAtBottom) scrollToDown(behavior);
  } catch (error) {
    console.error(error);
  }
};

/** Show a message that was just written, by someone else or on another device. */
const receiveMessage = (message: Message) => {
  const isKnown = messages.value.some((m) => m.id === message.id);
  // Measured before the message is shown, because photos are tall.
  const el = scrollMessage.value;
  // The chat was closed while this was loading.
  if (!el) return;
  const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
  insertMessage(message);

  if (isKnown) return;
  if (distanceFromBottom < 100) {
    scrollToDown();
  } else {
    showScrollToBottom.value = true;
  }
};

/** Something this user wrote was stored. Load it when this tab does not have it. */
const acknowledge = async (ack: MessageAck) => {
  if (
    outbox.sentIds.has(ack.client_message_id ?? "") ||
    messages.value.some((m) => m.id === ack.message_id)
  ) {
    return;
  }

  // Not simply after the newest one, because a reply can be here already.
  const time = Date.parse(ack.timestamp);
  const previous = messages.value
    .filter((m) => Date.parse(m.timestamp) < time)
    .at(-1);
  if (!previous) return syncMessages();

  try {
    const response = await apiClient.get<ApiResponse<RoomMessage>>(
      `/message/${ack.room_id}?limit=${pageLimit.value}&after_message_id=${previous.id}`,
    );
    response.data?.messages?.forEach(receiveMessage);
  } catch (error) {
    console.error(error);
  }
};

const editMessage = ({ id, content }: MessageEdit) => {
  const message = messages.value.find((m) => m.id === id);
  if (message) message.content = content;
};

/** Find the room of a direct chat that was opened from the user list. */
const findDirectRoom = async () => {
  try {
    const response = await apiClient.get<ApiResponse<CheckDirect>>(
      `/room/direct/${props.idUser}`,
    );

    roomId.value ??= response.data?.id || null;
  } catch (error) {
    console.error(error);
  }
};

const load = async () => {
  if (!roomId.value && props.idUser) await findDirectRoom();
  await syncMessages();
};

/** The room was created, by this side or by the other one. */
const adoptRoom = (id: string) => {
  if (roomId.value) return;
  roomId.value = id;
  syncMessages();
};

// This component is created again for every conversation, so a late response can
// only reach the chat that asked for it.
load();

watch(
  () => props.idRoom,
  (id) => {
    if (id) adoptRoom(id);
  },
);

watch(
  () => outbox.delivered.length,
  () => {
    for (const { message, rejected } of outbox.takeDelivered(
      props.conversation,
    )) {
      insertMessage(message);
      adoptRoom(message.room_id);

      if (rejected.length > 0) {
        toast.add({
          severity: "warn",
          summary: "Some files were not sent.",
          detail: rejected.join(", "),
          life: 8000,
        });
      }
    }
  },
  {
    immediate: true,
  },
);

watch(
  () => websocket.triggerUpdate,
  async () => {
    if (websocket.triggerUpdate === lastProcessedTriggerRef.value) return;

    lastProcessedTriggerRef.value = websocket.triggerUpdate;

    const msg = websocket.lastMessage;

    if (!msg) return;

    if (msg.type === "error" || msg.type === "error") {
      toast.add({
        severity: "error",
        summary: msg.body ?? "Something went wrong.",
      });

      websocket.setLastMessage(null);

      return;
    }

    if (msg.type === "upload_batch_status") {
      const data = msg.data ?? {};
      const status: string = data.status ?? "unknown";
      const totalFiles: number = data.total_files ?? 0;
      const successCount: number = data.success_count ?? 0;
      const failedCount: number = data.failed_count ?? 0;

      let toastSeverity:
        | "error"
        | "success"
        | "info"
        | "warn"
        | "secondary"
        | "contrast" = "info";

      let detail = "";

      if (status === "success") {
        toastSeverity = "success";
        detail = `${successCount}/${totalFiles} file(s) uploaded successfully`;
      } else if (status === "failed") {
        toastSeverity = "error";
        detail = `Upload failed — ${failedCount}/${totalFiles} file(s) failed`;
      } else if (status === "partial_failed") {
        toastSeverity = "error";
        detail = `${successCount}/${totalFiles} uploaded, ${failedCount} failed`;
      } else {
        detail = `Upload status: ${status}`;
      }

      toast.add({
        severity: toastSeverity,
        summary: "Upload Status",
        detail: detail,
        life: toastSeverity === "error" ? 5000 : 3000,
      });

      websocket.setLastMessage(null);

      return;
    }

    if (msg.room_id === roomId.value) {
      if (msg.type === "message.ack") acknowledge(msg.data.data);
      if (msg.type === "message_updated") editMessage(msg.data.data);
    }

    const isChatMessage =
      msg.room_id === roomId.value &&
      (msg.type === "text" ||
        msg.type === "image" ||
        msg.type === "file" ||
        msg.type === "mixed" ||
        msg.type === "message");

    if (isChatMessage) {
      const resolvedType =
        msg.type === "message" ? "text" : (msg.type as MessageType);

      const incomingMessage: Message = {
        id: msg.message_id || `ws-${Date.now()}`,
        room_id: msg.room_id,
        sender_id: msg.sender_id || "",
        sender_name: msg.sender_name || "",
        content: msg.body || "",
        message_type: resolvedType,
        timestamp: new Date(msg.timestamp || Date.now()).toISOString(),
        attachments: msg.attachments,
        files: msg.files,
      };

      receiveMessage(incomingMessage);
    }
    websocket.setLastMessage(null);
  },
  {
    immediate: true,
  },
);

watch(
  () => websocket.reconnectCount,
  () => load(),
);

/**
 * The bar above the messages and the chosen files below them take room away. The
 * newest message stays in view then.
 */
const resizeObserver = new ResizeObserver(() => {
  const el = scrollMessage.value;
  if (el && isAtBottom) el.scrollTop = el.scrollHeight;
});

onMounted(() => {
  scrollMessage.value?.addEventListener("scroll", handleScroll);
  resizeObserver.observe(scrollMessage.value);
});

onUnmounted(() => {
  scrollMessage.value?.removeEventListener("scroll", handleScroll);
  resizeObserver.disconnect();
  releasePreviews();
});
</script>

<template>
  <div class="w-full flex flex-col relative overflow-hidden" v-bind="$attrs">
    <div
      v-if="loadingMore"
      class="absolute top-2 left-0 right-0 flex justify-center z-10"
    >
      <ProgressSpinner
        aria-label="loading"
        stroke-width="14"
        animationDuration=".5s"
        style="width: 24px; height: 24px"
        :pt="{
          circle: {
            class: 'stroke-primary-light!',
          },
          circleTrack: { style: { stroke: 'transparent' } },
        }"
      />
    </div>
    <div
      ref="scrollMessage"
      class="flex-1 w-full min-h-0 overflow-y-auto overscroll-y-contain scroll-message pb-2"
    >
      <div :key="message?.id" v-for="(message, index) in visibleMessages">
        <!-- Date Separator -->
        <div
          v-if="
            showingDate(
              visibleMessages.map((val) => val.timestamp),
              message?.timestamp,
              index,
            )
          "
          class="w-full flex flex-col items-center my-3"
        >
          <div
            class="px-3 py-1 rounded-full bg-[#ffffff14] border border-neutral-300"
          >
            <div class="flex items-center justify-center">
              <span class="text-[10px] font-semibold text-neutral-textMuted">
                {{ formatDay(message?.timestamp) }}
              </span>
            </div>
          </div>
        </div>

        <!-- System Message -->
        <div
          v-if="message?.message_type === 'system'"
          class="w-full flex items-center justify-center my-2"
        >
          <p class="px-4 text-center text-xs font-medium wrap-anywhere">
            {{ message?.content }}
          </p>
        </div>

        <!-- Message Chat -->
        <div
          class="px-4 md:px-12 pt-4 pb-2"
          :class="`${selectedMessageIds?.includes(message?.id) ? 'bg-[#2563eb26]' : ''}`"
        >
          <div
            :class="`w-full flex flex-col transition-all duration-300 ${message?.sender_id === auth?.user?.user_id ? 'items-end' : 'items-start'}`"
          >
            <!-- @click="toggleMessageSelection(message?.id)" -->
            <div
              v-if="
                message?.message_type !== 'system' &&
                (message?.content || message?.attachments?.length)
              "
              @contextmenu.prevent="openMessageMenu($event, message)"
              :class="`group max-w-[80%] min-w-30 wrap-anywhere px-3 pt-1 pb-2 rounded-2xl cursor-pointer border border-neutral-300 shadow-sm ${message?.sender_id === auth?.user?.user_id ? 'bg-primary-lighter rounded-br-sm text-white' : 'bg-neutral-white rounded-bl-sm text-black'}`"
            >
              <div
                v-if="message?.sender_id !== auth?.user?.user_id"
                class="flex items-start justify-between gap-2"
              >
                <span class="text-xs font-semibold text-neutral-textMain">
                  {{ message?.sender_name }}
                </span>
                <button
                  v-if="canReport(message)"
                  type="button"
                  aria-label="Message options"
                  class="touch-area relative -mr-1 shrink-0 cursor-pointer rounded-full text-neutral-textMuted opacity-0 transition-opacity group-hover:opacity-100 hover:text-black focus-visible:opacity-100 pointer-coarse:opacity-100"
                  @click.stop="openMessageMenu($event, message)"
                >
                  <Icon
                    icon="material-symbols:keyboard-arrow-down-rounded"
                    class="size-5"
                  />
                </button>
              </div>
              <MessageAttachments
                v-if="message?.attachments?.length"
                :attachments="message.attachments"
                :type="message.message_type"
                :files="message.files"
                :own="message.sender_id === auth?.user?.user_id"
              />
              <!-- Content Message -->
              <p
                v-if="message?.content"
                :class="`text-xs pointer-coarse:text-sm ${message?.sender_id === auth?.user?.user_id ? 'text-white pt-2' : 'text-primary-base'}`"
              >
                {{ message?.content }}
              </p>
              <div class="flex flex-col items-end mt-px">
                <span
                  :class="`flex items-center gap-1 text-[10px] ${message?.sender_id === auth?.user?.user_id ? 'text-[#ffffff99]' : 'text-neutral-textMuted'}`"
                >
                  {{ formatTime(message?.timestamp) }}
                  <Icon
                    v-if="message?.status === 'sending'"
                    icon="mdi:clock-outline"
                    aria-label="Sending"
                  />
                </span>
              </div>
            </div>
            <div
              v-if="message?.status === 'failed'"
              class="mt-1 flex flex-wrap items-center justify-end gap-x-3 text-xs font-medium text-error"
            >
              <span v-if="message.error">{{ message.error }}</span>
              <button
                v-if="!message.refused"
                type="button"
                class="cursor-pointer hover:underline pointer-coarse:min-h-11 pointer-coarse:px-1"
                @click="outbox.retry(message.id)"
              >
                Not sent. Try again
              </button>
              <button
                type="button"
                class="cursor-pointer hover:underline pointer-coarse:min-h-11 pointer-coarse:px-1"
                @click="outbox.discard(message.id)"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
    <!-- Sticky bottom: pending preview + input bar -->
    <div class="relative w-full bg-neutral-white shrink-0">
      <!-- Button to latest -->
      <Transition
        enter-active-class="transition duration-200"
        leave-active-class="transition duration-200"
        enter-from-class="opacity-0 translate-y-2"
        leave-to-class="opacity-0 translate-y-2"
      >
        <Button
          v-if="showScrollToBottom"
          @click="scrollToDown()"
          rounded
          aria-label="Newest messages"
          class="absolute! bottom-20 right-4 shadow-xl z-50 bg-primary! text-primary-contrast! border! border-neutral-300!"
          :class="
            pendingImages.length + pendingFiles.length > 0
              ? 'bottom-full! mb-5.5'
              : 'mb-(--safe-bottom)'
          "
        >
          <template #icon>
            <Icon icon="material-symbols:keyboard-arrow-down" class="text-xl" />
          </template>
        </Button>
      </Transition>
      <!-- Shown in place of the input area, when nothing can be sent. -->
      <slot name="composer" />
      <!-- Input area -->
      <div
        v-if="!$slots.composer"
        class="w-full bg-transparent pb-[calc(0.5rem+var(--safe-bottom))]"
      >
        <!-- Pending Attachments Preview (WhatsApp style) -->
        <Transition
          enter-active-class="transition-all duration-300 ease-out"
          leave-active-class="transition-all duration-200 ease-in"
          enter-from-class="opacity-0 translate-y-3"
          leave-to-class="opacity-0 translate-y-3"
        >
          <div
            v-if="pendingImages.length > 0 || pendingFiles.length > 0"
            class="mx-2 mb-2 flex max-h-[calc(var(--visible-height)*0.45)] flex-col rounded-2xl border border-neutral-200 bg-white shadow-md overflow-hidden"
          >
            <!-- Header bar -->
            <div
              class="flex shrink-0 items-center justify-between px-3 py-2 pointer-coarse:py-0 bg-neutral-50 border-b border-neutral-200"
            >
              <span
                class="text-xs font-semibold text-neutral-500 uppercase tracking-wide"
              >
                {{ pendingImages.length + pendingFiles.length }} file(s)
              </span>
              <button
                @click="clearAllPending"
                class="text-xs text-red-400 hover:text-red-600 font-medium transition-colors cursor-pointer pointer-coarse:min-h-11 pointer-coarse:px-2 pointer-coarse:-mr-2"
              >
                Delete All
              </button>
            </div>

            <div class="min-h-0 overflow-y-auto">
              <!-- Image Previews -->
              <div
                v-if="pendingImages.length > 0"
                class="flex gap-2 p-3 flex-wrap"
              >
                <div
                  v-for="(preview, i) in pendingImagePreviews"
                  :key="i"
                  class="relative group shrink-0"
                >
                  <div
                    class="w-16 h-16 rounded-xl overflow-hidden border border-neutral-200 shadow-sm"
                  >
                    <img
                      :src="preview"
                      :alt="pendingImages[i]?.name"
                      class="w-full h-full object-cover"
                    />
                  </div>
                  <!-- Remove button -->
                  <button
                    @click="removePendingImage(i)"
                    class="touch-area absolute -top-1.5 -right-1.5 w-5 h-5 pointer-coarse:size-6 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center shadow-md transition-all opacity-0 group-hover:opacity-100 pointer-coarse:opacity-100 cursor-pointer z-10"
                  >
                    <Icon icon="material-symbols:close" class="size-3" />
                  </button>
                  <!-- File name -->
                  <p
                    class="mt-1 text-[9px] text-neutral-400 truncate w-16 text-center"
                  >
                    {{ pendingImages[i]?.name }}
                  </p>
                </div>
              </div>

              <!-- Document Previews -->
              <div
                v-if="pendingFiles.length > 0"
                class="flex flex-col gap-1 px-3 pb-3"
                :class="{
                  'pt-0': pendingImages.length > 0,
                  'pt-3': pendingImages.length === 0,
                }"
              >
                <div
                  v-for="(file, i) in pendingFiles"
                  :key="i"
                  class="flex items-center gap-3 px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 group relative"
                >
                  <!-- File icon -->
                  <div
                    class="w-9 h-9 rounded-lg bg-primary-lighter/20 flex items-center justify-center shrink-0"
                  >
                    <Icon
                      icon="material-symbols:picture-as-pdf"
                      class="size-5 text-primary-base"
                    />
                  </div>
                  <!-- File info -->
                  <div class="flex-1 min-w-0">
                    <p class="text-xs font-medium text-neutral-700 truncate">
                      {{ file.name }}
                    </p>
                    <p class="text-[10px] text-neutral-400">
                      {{ (file.size / 1024).toFixed(1) }} KB
                    </p>
                  </div>
                  <!-- Remove -->
                  <button
                    @click="removePendingFile(i)"
                    class="touch-area relative opacity-0 group-hover:opacity-100 pointer-coarse:opacity-100 w-6 h-6 rounded-full bg-red-100 hover:bg-red-200 text-red-500 flex items-center justify-center transition-all cursor-pointer shrink-0"
                  >
                    <Icon icon="material-symbols:close" class="size-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </Transition>

        <Form @submit="handleSendMessage" class="h-12.5 px-2">
          <InputGroup
            class="bg-neutral-inputBg! border border-neutral-300 text-neutral-400! rounded-full h-12 overflow-hidden px-2 items-center"
            :class="{
              'border-primary-light! ring-1! ring-primary-light/30!':
                pendingImages.length > 0 || pendingFiles.length > 0,
            }"
          >
            <Button
              ref="attachmentButtonRef"
              @click="toggleAttachment"
              v-tooltip.top="{
                value: 'Attach',
                pt: {
                  arrow: {
                    style: {
                      borderBottomColor: 'var(--p-primary-color)',
                    },
                  },
                  text: 'bg-primary! text-primary-contrast! text-sm! font-regular!',
                },
              }"
              unstyled
              class="touch-target pointer-coarse:my-0 flex gap-4 p-2 my-1 items-center rounded-full cursor-pointer transition-all duration-500 hover:bg-[#F0F2FF]"
            >
              <template #icon>
                <span class="relative">
                  <Icon icon="material-symbols:add" class="size-6" />
                  <!-- Badge jumlah pending -->
                  <span
                    v-if="pendingImages.length + pendingFiles.length > 0"
                    class="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-primary-lighter text-white text-[9px] font-bold flex items-center justify-center leading-none"
                  >
                    {{ pendingImages.length + pendingFiles.length }}
                  </span>
                </span>
              </template>
            </Button>

            <Button
              v-tooltip.top="{
                value: 'Emojis, GIFs, Stickers',
                pt: {
                  arrow: {
                    style: {
                      borderBottomColor: 'var(--p-primary-color)',
                    },
                  },
                  text: 'bg-primary! text-primary-contrast! text-sm! font-regular!',
                },
              }"
              unstyled
              class="touch-target pointer-coarse:my-0 flex gap-4 p-2 my-1 items-center rounded-full cursor-pointer transition-all duration-500 hover:bg-[#F0F2FF]"
            >
              <template #icon>
                <span>
                  <Icon
                    icon="material-symbols:sticker-outline"
                    class="size-6"
                  />
                </span>
              </template>
            </Button>
            <InputText
              v-model="messageModel"
              name="message"
              placeholder="Type a message"
              enterkeyhint="send"
              class="flex-1 bg-transparent border-0 shadow-none text-black/70! placeholder:text-black/50!"
              :pt="{
                root: {
                  class:
                    '!bg-transparent !border-0 !shadow-none focus:!ring-0 px-3',
                },
              }"
            />

            <!-- Without taking the focus, or the keyboard closes after every message. -->
            <Button
              type="submit"
              @mousedown.prevent
              v-tooltip.top="{
                value: 'Send',
                pt: {
                  arrow: {
                    style: {
                      borderBottomColor: 'var(--p-primary-color)',
                    },
                  },
                  text: 'bg-primary! text-primary-contrast! text-sm! font-regular!',
                },
              }"
              unstyled
              class="touch-target pointer-coarse:my-0 flex gap-4 p-2 my-1 items-center rounded-full cursor-pointer transition-all duration-500 bg-primary-lighter hover:bg-primary-lighter/80"
            >
              <template #icon>
                <span>
                  <Icon
                    icon="material-symbols:send"
                    class="size-6 text-white"
                  />
                </span>
              </template>
            </Button>
          </InputGroup>
        </Form>
      </div>
    </div>
  </div>

  <!-- Hidden File Inputs -->
  <input
    ref="imageInput"
    type="file"
    :accept="PHOTO_TYPES.join()"
    multiple
    class="hidden"
    @change="onSelectImages"
  />

  <input
    ref="documentInput"
    type="file"
    :accept="DOCUMENT_TYPES.join()"
    multiple
    class="hidden"
    @change="onSelectDocuments"
  />

  <!-- Menu of a message -->
  <div
    v-if="messageMenu"
    class="fixed inset-0 z-999"
    @click="closeMessageMenu"
    @contextmenu.prevent="closeMessageMenu"
  >
    <div
      class="absolute w-42 rounded-xl border bg-white py-2 text-black shadow-xl"
      :style="{ top: `${messageMenu.y}px`, left: `${messageMenu.x}px` }"
      @click.stop
    >
      <button
        type="button"
        class="flex w-full cursor-pointer items-center gap-3 px-4 py-2 text-sm text-red-500 hover:bg-neutral-100"
        @click="reportMessage"
      >
        <Icon icon="carbon:warning-alt" class="size-4" />
        <span>Report</span>
      </button>
    </div>
  </div>

  <!-- Dialog Attachments -->
  <div
    v-if="visibleAttachment"
    class="fixed inset-0 z-999"
    @click="visibleAttachment = false"
  >
    <div
      class="absolute bg-white rounded-xl shadow-xl border py-2 min-w-40"
      :style="{
        top: `${menuPosition.top}px`,
        left: `${menuPosition.left}px`,
      }"
      @click.stop
    >
      <button
        v-for="item in items"
        :key="item.label"
        @click="
          item.action?.();
          visibleAttachment = false;
        "
        class="w-full px-4 py-3 flex items-center gap-3 hover:bg-neutral-100 text-sm cursor-pointer"
      >
        <Icon v-if="item.icon" :icon="item.icon" />
        <span>{{ item.label }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.scroll-message::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

.scroll-message::-webkit-scrollbar-track {
  background: #f1f1f1;
  border-radius: 4px;
}

.scroll-message::-webkit-scrollbar-thumb {
  background: #888;
  border-radius: 4px;
}

.scroll-message::-webkit-scrollbar-thumb:hover {
  background: #555;
}
</style>
