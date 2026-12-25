<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import type { Message, ChatMessageProps } from "@/types/chatMessage";
import apiClient from "@/lib/apiClient";
import type { RoomMessage } from "@/types/room";
import { formatDate, formatTime } from "@/utils/dateFormat";
import { useAuthStore } from "@/stores/auth";
import type { ApiResponse } from "@/types/general";
import { toTitleCase } from "@/utils/stringFormat";
import {
  Button,
  Image,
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
import { useOutboxStore } from "@/stores/outbox";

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
const loadingMessage = ref<boolean>(true);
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
const pendingImages = ref<File[]>([]);
const pendingFiles = ref<File[]>([]);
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

const handleScroll = async (event: Event) => {
  const el = event.target as HTMLElement;

  const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;

  showScrollToBottom.value = distanceFromBottom > 150;

  // load pesan lama
  if (
    el.scrollTop <= 20 &&
    hasMore.value &&
    nextCursor.value &&
    !loadingMore.value
  ) {
    await fetchMessage(
      `&next_cursor=${encodeURIComponent(nextCursor.value)}`,
      true,
    );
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

const pendingImagePreviews = ref<string[]>([]);

const onSelectImages = (event: Event) => {
  const input = event.target as HTMLInputElement;

  if (!input.files) return;

  const newFiles = Array.from(input.files);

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

  const newFiles = Array.from(input.files);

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

const clearAllPending = () => {
  pendingImagePreviews.value.forEach((url) => URL.revokeObjectURL(url));
  pendingImages.value = [];
  pendingImagePreviews.value = [];
  pendingFiles.value = [];
};

const toggleAttachment = (event: MouseEvent) => {
  event.preventDefault();
  event.stopPropagation();

  const el = attachmentButtonRef.value?.$el ?? attachmentButtonRef.value;

  if (!el) return;

  const rect = el.getBoundingClientRect();

  menuPosition.value = {
    top: rect.top - 115,
    left: rect.left - 50,
  };

  items.value = [
    {
      label: "Document",
      icon: "mdi:file-outline",
      action: openDocumentPicker,
    },
    {
      label: "Photos & Videos",
      icon: "material-symbols:perm-media-rounded",
      action: openImagePicker,
    },
  ];
  visibleAttachment.value = !visibleAttachment.value;
};

const handleSendMessage = async () => {
  const hasAttachments =
    pendingImages.value.length > 0 || pendingFiles.value.length > 0;

  // Attachments need a room, which the first text message creates.
  if (hasAttachments && roomId.value) return await sendAttachments();
  sendText();
};

const sendText = () => {
  const content = messageModel.value ?? "";
  if (!content.trim()) return;

  outbox.send({
    conversation: props.conversation,
    roomId: roomId.value,
    targetUserId: props.idUser,
    senderId: auth.user?.user_id ?? "",
    senderName: auth.user?.username ?? "",
    content,
  });
  messageModel.value = "";
  scrollToDown();
};

const scrollToDown = async () => {
  await nextTick();

  if (!scrollMessage.value) return;

  scrollMessage.value.scrollTo({
    top: scrollMessage.value.scrollHeight,
    behavior: "smooth",
  });

  showScrollToBottom.value = false;
};

const sendAttachments = async () => {
  const hasText = messageModel.value && messageModel.value?.trim().length > 0;
  const hasImages = pendingImages.value && pendingImages.value?.length > 0;
  const hasFiles = pendingFiles.value && pendingFiles.value?.length > 0;

  const now = new Date().toISOString();

  // Kirim gambar (optimistic update)
  if (hasImages) {
    if (!hasImages) return;
    const content = hasText ? messageModel.value?.trim() : undefined;
    const attachments = [...pendingImagePreviews.value];

    const optimisticMessage: Message = {
      id: `temp-image-${Date.now()}`,
      room_id: roomId.value as string,
      sender_id: auth.session?.user?.user_id ?? "",
      sender_name: auth.session?.user?.username ?? "",
      content: content as string,
      // content: content || `🖼️ ${pendingImages.value?.length} image(s)`,
      message_type: "image",
      timestamp: now,
      attachments: attachments,
    };

    messages.value = [...(messages.value ?? []), optimisticMessage];

    const imagesToUpload = [...pendingImages.value];
    const textContent = messageModel.value as string;

    // Clear pending sebelum upload
    clearAllPending();
    messageModel.value = null;

    await uploadImage(roomId.value as string, imagesToUpload, textContent);
  } else if (hasFiles) {
    if (!hasFiles) return;
    // Optimistic message untuk file
    const fileNames = pendingFiles.value.map((f) => f.name).join(", ");
    const optimisticFileMessage: Message = {
      id: `temp-file-${Date.now()}`,
      room_id: roomId.value as string,
      sender_id: auth.session?.user?.user_id ?? "",
      sender_name: auth.session?.user?.username ?? "",
      content: `📎 ${fileNames}`,
      message_type: "file",
      timestamp: now,
    };

    messages.value = [...(messages.value ?? []), optimisticFileMessage];

    const filesToUpload = [...pendingFiles.value];
    const textContent = messageModel.value as string;

    // Clear pending sebelum upload
    clearAllPending();
    messageModel.value = null;

    await uploadFiles(roomId.value as string, filesToUpload, textContent);
  }

  scrollToDown();
};

const fetchMessage = async (additionalParams?: string, isLoadMore = false) => {
  if (!roomId.value) return;

  if (isLoadMore) {
    loadingMore.value = true;
  } else {
    loadingMessage.value = true;
  }

  try {
    const endpoint = `/message/${roomId.value}?limit=${pageLimit.value}${
      additionalParams ?? ""
    }`;

    const response = await apiClient.get<ApiResponse<RoomMessage>>(endpoint);

    const olderMessages = response.data?.messages
      ? response.data?.messages?.reverse()
      : [];

    nextCursor.value = response.data?.next_cursor;
    hasMore.value = response.data?.has_more ?? false;

    if (!isLoadMore) {
      messages.value = olderMessages;

      await nextTick();

      scrollToDown();
    } else {
      const el = scrollMessage.value;

      const previousHeight = el.scrollHeight;

      messages.value = [...olderMessages, ...(messages.value ?? [])];

      await nextTick();

      const newHeight = el.scrollHeight;

      el.scrollTop += newHeight - previousHeight;
    }
  } catch (error) {
    console.error(error);
  } finally {
    loadingMessage.value = false;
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
    const isTemp = (m: Message) => m.id.startsWith("temp-");

    // Local bubbles that the server has not stored.
    const unsaved = current.filter(
      (m) =>
        isTemp(m) &&
        !latest.some(
          (l) => l.sender_id === m.sender_id && l.content === m.content,
        ),
    );
    const others = current.filter((m) => !isTemp(m) && !latestIds.has(m.id));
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

    messages.value = [...history, ...latest, ...arrived, ...unsaved];
    isLoaded.value = true;

    if (wasAtBottom) scrollToDown();
  } catch (error) {
    console.error(error);
  }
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

const uploadImage = async (room: string, images: File[], content?: string) => {
  try {
    const formData = new FormData();
    formData.append("room_id", room);

    images.forEach((image) => {
      formData.append("images", image);
    });

    if (content) {
      formData.append("content", content);
    }

    await apiClient.post("/message/upload", formData);
    await fetchMessage();
  } catch (error) {
    console.error(error);
    toast.add({
      severity: "error",
      summary: "Gagal mengunggah gambar.",
    });
  }
};

const uploadFiles = async (room: string, files: File[], content?: string) => {
  try {
    const formData = new FormData();
    formData.append("room_id", room);

    files.forEach((file) => {
      formData.append("files", file);
    });

    if (content) {
      formData.append("content", content);
    }

    await apiClient.post("/message/upload", formData);
    await fetchMessage();
  } catch (error) {
    console.error(error);
    toast.add({
      severity: "error",
      summary: "Gagal mengunggah file.",
    });
  }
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
    for (const message of outbox.takeDelivered(props.conversation)) {
      insertMessage(message);
      adoptRoom(message.room_id);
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

    const isChatMessage =
      msg.room_id === roomId.value &&
      (msg.type === "text" ||
        msg.type === "image" ||
        msg.type === "file" ||
        msg.type === "message");

    if (isChatMessage) {
      const resolvedType =
        msg.type === "image" ? "image" : msg.type === "file" ? "file" : "text";

      const incomingMessage: Message = {
        id: msg.message_id || `ws-${Date.now()}`,
        room_id: msg.room_id,
        sender_id: msg.sender_id || "",
        sender_name: msg.sender_name || "",
        content: msg.body || "",
        message_type: resolvedType,
        timestamp: new Date(msg.timestamp || Date.now()).toISOString(),
      };

      const existingIndex = messages.value.findIndex(
        (m) =>
          m.id === incomingMessage.id ||
          (m.id.startsWith("temp-image-") &&
            m.sender_name === incomingMessage.sender_name &&
            m.room_id === incomingMessage.room_id) ||
          (m.id.startsWith("temp-file-") &&
            m.sender_name === incomingMessage.sender_name &&
            m.room_id === incomingMessage.room_id),
      );

      if (existingIndex !== -1) {
        const updatedMessages = [...messages.value];
        updatedMessages[existingIndex] = incomingMessage;
        messages.value = updatedMessages;
      } else {
        insertMessage(incomingMessage);

        await nextTick();

        const el = scrollMessage.value;

        const distanceFromBottom =
          el.scrollHeight - el.scrollTop - el.clientHeight;

        if (distanceFromBottom < 100) {
          scrollToDown();
        } else {
          showScrollToBottom.value = true;
        }
      }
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

onMounted(() => {
  scrollMessage.value?.addEventListener("scroll", handleScroll);
});

onUnmounted(() => {
  scrollMessage.value?.removeEventListener("scroll", handleScroll);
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
      class="flex-1 w-full min-h-0 overflow-y-auto scroll-message pb-2"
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
                {{ toTitleCase(formatDate(message?.timestamp, false)) }}
              </span>
            </div>
          </div>
        </div>

        <!-- System Message -->
        <div
          v-if="message?.message_type === 'system'"
          class="w-full flex items-center justify-center my-2"
        >
          <p class="text-xs font-medium">
            {{ message?.content }}
          </p>
        </div>

        <!-- Message Chat -->
        <div
          class="px-12 pt-4 pb-2"
          :class="`${selectedMessageIds?.includes(message?.id) ? 'bg-[#2563eb26]' : ''}`"
        >
          <div
            :class="`w-full flex flex-col transition-all duration-300 ${message?.sender_id === auth?.user?.user_id ? 'items-end' : 'items-start'}`"
          >
            <!-- @click="toggleMessageSelection(message?.id)" -->
            <div
              v-if="message?.message_type === 'file'"
              @contextmenu.prevent="toggleMessageSelection(message?.id)"
              :class="`max-w-[80%] min-w-30 px-3 pt-1 pb-2 rounded-2xl cursor-pointer border border-neutral-300 shadow-sm ${message?.sender_id === auth?.user?.user_id ? 'bg-primary-lighter rounded-br-sm text-white' : 'bg-neutral-white rounded-bl-sm text-black'}`"
            >
              <div v-if="message?.sender_id !== auth?.user?.user_id">
                <span class="text-xs font-semibold text-neutral-textMain">
                  {{ message?.sender_name }}
                </span>
              </div>

              <div>
                <!-- Content File -->
                <span
                  :class="`text-xs ${message?.sender_id === auth?.user?.user_id ? 'text-white' : 'text-primary-base'}`"
                >
                  {{ message?.content?.replace("📎 ", "") || "File" }}
                </span>
              </div>
            </div>
            <div
              v-else-if="
                message?.message_type === 'image' && message?.attachments
              "
              @contextmenu.prevent="toggleMessageSelection(message?.id)"
              :class="`max-w-[80%] min-w-30 px-3 pt-1 pb-2 rounded-2xl cursor-pointer border border-neutral-300 shadow-sm ${message?.sender_id === auth?.user?.user_id ? 'bg-primary-lighter rounded-br-sm text-white' : 'bg-neutral-white rounded-bl-sm text-black'}`"
            >
              <div v-if="message?.sender_id !== auth?.user?.user_id">
                <span class="text-xs font-semibold text-neutral-textMain">
                  {{ message?.sender_name }}
                </span>
              </div>

              <div>
                <!-- Content Image -->
                <div
                  :class="`${message?.attachments?.length > 1 ? 'grid grid-cols-2' : 'grid grid-cols-1'} gap-1 rounded-xl overflow-hidden py-2 relative`"
                >
                  <div
                    v-if="message?.attachments?.length > 0"
                    v-for="(image, index) in message?.attachments?.slice(0, 4)"
                    :key="index"
                    :class="`${message?.attachments?.length > 1 ? 'w-25! h-25! rounded-lg!' : 'w-45! h-45! rounded-xl!'}`"
                  >
                    <Image
                      :src="image"
                      :alt="image"
                      preview
                      :pt="{
                        root: {
                          class: 'w-full h-full',
                        },
                        image: {
                          class: 'w-full h-full object-cover',
                        },
                      }"
                    />
                  </div>
                  <div
                    v-if="message?.attachments?.length > 4"
                    class="absolute right-0 bottom-0 w-25 h-25 rounded-lg flex flex-col justify-center items-center bg-[#00000080]"
                  >
                    <span class="text-sm font-semibold text-white">
                      + {{ message?.attachments?.length - 4 }}
                    </span>
                  </div>
                </div>
                <!-- Content Message -->
                <p
                  v-if="message?.content"
                  :class="`text-xs ${message?.sender_id === auth?.user?.user_id ? 'text-white' : 'text-primary-base'}`"
                >
                  {{ message?.content }}
                </p>
                <div class="flex flex-col items-end mt-px">
                  <span
                    :class="`text-[10px] ${message?.sender_id === auth?.user?.user_id ? 'text-[#ffffff99]' : 'text-neutral-textMuted'}`"
                  >
                    {{ formatTime(message?.timestamp) }}
                  </span>
                </div>
              </div>
            </div>
            <div
              v-else-if="message?.content && message?.message_type !== 'system'"
              @contextmenu.prevent="toggleMessageSelection(message?.id)"
              :class="`max-w-[80%] min-w-30 px-3 pt-1 pb-2 rounded-2xl cursor-pointer border border-neutral-300 shadow-sm ${message?.sender_id === auth?.user?.user_id ? 'bg-primary-lighter rounded-br-sm text-white' : 'bg-neutral-white rounded-bl-sm text-black'}`"
            >
              <div v-if="message?.sender_id !== auth?.user?.user_id">
                <span class="text-xs font-semibold text-neutral-textMain">
                  {{ message?.sender_name }}
                </span>
              </div>
              <!-- Content Message -->
              <p
                :class="`text-xs ${message?.sender_id === auth?.user?.user_id ? 'text-white pt-2' : 'text-primary-base'}`"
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
            <button
              v-if="message?.status === 'failed'"
              type="button"
              class="mt-1 text-xs font-medium text-error cursor-pointer hover:underline"
              @click="outbox.retry(message.id)"
            >
              Not sent. Try again
            </button>
          </div>
        </div>
      </div>
    </div>
    <!-- Sticky bottom: pending preview + input bar -->
    <div class="w-full bg-neutral-white shrink-0">
      <!-- Button to latest -->
      <Transition
        enter-active-class="transition duration-200"
        leave-active-class="transition duration-200"
        enter-from-class="opacity-0 translate-y-2"
        leave-to-class="opacity-0 translate-y-2"
      >
        <Button
          v-if="showScrollToBottom"
          @click="scrollToDown"
          rounded
          class="absolute! bottom-20 right-4 shadow-xl z-50 bg-primary! text-primary-contrast! border! border-neutral-300!"
        >
          <template #icon>
            <Icon icon="material-symbols:keyboard-arrow-down" class="text-xl" />
          </template>
        </Button>
      </Transition>
      <!-- Input area -->
      <div class="w-full bg-transparent pb-2">
        <!-- Pending Attachments Preview (WhatsApp style) -->
        <Transition
          enter-active-class="transition-all duration-300 ease-out"
          leave-active-class="transition-all duration-200 ease-in"
          enter-from-class="opacity-0 translate-y-3"
          leave-to-class="opacity-0 translate-y-3"
        >
          <div
            v-if="pendingImages.length > 0 || pendingFiles.length > 0"
            class="mx-2 mb-2 rounded-2xl border border-neutral-200 bg-white shadow-md overflow-hidden"
          >
            <!-- Header bar -->
            <div
              class="flex items-center justify-between px-3 py-2 bg-neutral-50 border-b border-neutral-200"
            >
              <span
                class="text-xs font-semibold text-neutral-500 uppercase tracking-wide"
              >
                {{ pendingImages.length + pendingFiles.length }} file(s)
              </span>
              <button
                @click="clearAllPending"
                class="text-xs text-red-400 hover:text-red-600 font-medium transition-colors cursor-pointer"
              >
                Delete All
              </button>
            </div>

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
                  class="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center shadow-md transition-all opacity-0 group-hover:opacity-100 cursor-pointer z-10"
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
                    :icon="
                      file.type.includes('pdf')
                        ? 'material-symbols:picture-as-pdf'
                        : file.type.includes('word') ||
                            file.name.endsWith('.docx')
                          ? 'material-symbols:description'
                          : file.type.includes('sheet') ||
                              file.name.endsWith('.xlsx')
                            ? 'material-symbols:table'
                            : 'material-symbols:attach-file'
                    "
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
                  class="opacity-0 group-hover:opacity-100 w-6 h-6 rounded-full bg-red-100 hover:bg-red-200 text-red-500 flex items-center justify-center transition-all cursor-pointer shrink-0"
                >
                  <Icon icon="material-symbols:close" class="size-3.5" />
                </button>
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
              class="flex gap-4 p-2 my-1 items-center rounded-full cursor-pointer transition-all duration-500 hover:bg-[#F0F2FF]"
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
              class="flex gap-4 p-2 my-1 items-center rounded-full cursor-pointer transition-all duration-500 hover:bg-[#F0F2FF]"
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
              class="flex-1 bg-transparent border-0 shadow-none text-black/70! placeholder:text-black/50!"
              :pt="{
                root: {
                  class:
                    '!bg-transparent !border-0 !shadow-none focus:!ring-0 px-3',
                },
              }"
            />

            <Button
              type="submit"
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
              class="flex gap-4 p-2 my-1 items-center rounded-full cursor-pointer transition-all duration-500 bg-primary-lighter hover:bg-primary-lighter/80"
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
    accept="image/*,video/*"
    multiple
    class="hidden"
    @change="onSelectImages"
  />

  <input
    ref="documentInput"
    type="file"
    multiple
    class="hidden"
    @change="onSelectDocuments"
  />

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
