import apiClient, { ApiError } from "@/lib/apiClient";
import type { Message, MessageType } from "@/types/chatMessage";
import type { ApiResponse } from "@/types/general";
import type { DirectRoomMeta } from "@/types/direct";
import type { UploadBatch } from "@/types/upload";
import { sendAttachments } from "@/services/upload/uploadService";
import { defineStore } from "pinia";

/** In characters. The backend checks it again, this only answers sooner. */
export const MAX_TEXT_LENGTH = 10_000;

const SEND_TIMEOUT_MS = 20_000;

/** A message that the server has not confirmed yet. */
export interface OutboxMessage extends Message {
  /** Also sent to the server, so a retry never stores the message twice. */
  client_message_id: string;
  /** The chat it was written in, see `conversationKey` in the room store. */
  conversation: string;
  /** Recipient of a direct chat. Null in a group. */
  target_user_id: string | null;
  status: "sending" | "failed";
  /** Failed for a reason that can pass, such as a lost connection. */
  retryable: boolean;
  /** Files to upload. Empty for a text message. */
  files: File[];
  /** Upload progress, so a retry continues where it stopped. */
  batch: UploadBatch | null;
}

export interface DeliveredMessage {
  conversation: string;
  message: Message;
  /** Names of files that the server refused. The message has the others. */
  rejected: string[];
}

interface OutboxState {
  items: OutboxMessage[];
  /** Stored messages, waiting for the open chat to show them. */
  delivered: DeliveredMessage[];
  /** The newest stored message, for the list of chats. */
  lastSent: Message | null;
  /** The `client_message_id` of everything sent from this tab, delivered or not. */
  sentIds: Set<string>;
  /** Text typed but not sent, by conversation. */
  drafts: Record<string, string>;
  /** Files chosen but not sent, by conversation. */
  draftFiles: Record<string, DraftFiles>;
}

interface DraftFiles {
  images: File[];
  documents: File[];
}

/** The last delivery of each conversation, so messages keep their order. */
const queues = new Map<string, Promise<void>>();

const isTemporary = (error: unknown): boolean =>
  !(error instanceof ApiError) ||
  error.status >= 500 ||
  error.status === 408 ||
  error.status === 429;

/**
 * Sends messages independently of the open chat. Every message carries its
 * own recipient, so switching chats cannot redirect it, and it stays here as
 * failed until the server has stored it.
 */
export const useOutboxStore = defineStore("outbox", {
  state: (): OutboxState => ({
    items: [],
    delivered: [],
    lastSent: null,
    sentIds: new Set(),
    drafts: {},
    draftFiles: {},
  }),

  actions: {
    send(message: {
      conversation: string;
      roomId: string | null;
      targetUserId: string | null;
      senderId: string;
      senderName: string;
      content: string;
      files?: File[];
    }) {
      const id = crypto.randomUUID();
      const files = message.files ?? [];
      this.sentIds.add(id);
      this.items.push({
        id,
        client_message_id: id,
        conversation: message.conversation,
        room_id: message.roomId ?? "",
        target_user_id: message.targetUserId,
        sender_id: message.senderId,
        sender_name: message.senderName,
        content: message.content,
        message_type: messageType(files),
        attachments: files.map((file) => URL.createObjectURL(file)),
        files,
        batch: null,
        timestamp: new Date().toISOString(),
        status: "sending",
        retryable: false,
      });
      this.enqueue(id, message.conversation);
    },

    retry(id: string) {
      const item = this.items.find((i) => i.id === id);
      if (item?.status !== "failed") return;
      item.status = "sending";
      item.error = undefined;
      item.refused = false;
      this.enqueue(id, item.conversation);
    },

    /** Give up on a message that failed. */
    discard(id: string) {
      const item = this.items.find((i) => i.id === id);
      if (item?.status === "failed") this.remove(item);
    },

    remove(item: OutboxMessage) {
      item.attachments?.forEach((url) => URL.revokeObjectURL(url));
      this.items = this.items.filter((i) => i.id !== item.id);
    },

    /** Forget everything, when the user logs out. */
    clear() {
      this.items.forEach((item) => this.remove(item));
      this.$reset();
    },

    /** Call when the connection is back. */
    retryAll() {
      for (const item of this.items) if (item.retryable) this.retry(item.id);
    },

    takeDelivered(conversation: string): DeliveredMessage[] {
      const taken = this.delivered.filter(
        (d) => d.conversation === conversation,
      );
      if (taken.length > 0) {
        this.delivered = this.delivered.filter(
          (d) => d.conversation !== conversation,
        );
      }
      return taken;
    },

    setDraft(conversation: string, text: string) {
      this.drafts[conversation] = text;
    },

    setDraftFiles(conversation: string, files: DraftFiles) {
      this.draftFiles[conversation] = files;
    },

    enqueue(id: string, conversation: string) {
      const previous = queues.get(conversation) ?? Promise.resolve();
      queues.set(
        conversation,
        previous.then(() => this.deliver(id)),
      );
    },

    async deliver(id: string): Promise<void> {
      // A logout empties the store. Nothing that was waiting may be sent then,
      // because the next request would use the next user's token.
      const find = () => this.items.find((i) => i.id === id);
      const item = find();
      if (!item) return;

      try {
        let sent: Omit<DeliveredMessage, "conversation"> | null = null;

        if (!item.room_id) {
          const first = await openDirectRoom(item);
          if (!find()) return;
          for (const other of this.items) {
            if (other.conversation === item.conversation) {
              other.room_id = first.roomId;
            }
          }
          if (first.message) sent = { message: first.message, rejected: [] };
        }

        if (!sent && item.files.length > 0) {
          sent = await sendAttachments({
            roomId: item.room_id,
            content: item.content,
            clientMessageId: item.client_message_id,
            files: item.files,
            batch: item.batch,
            setBatch: (batch) => {
              item.batch = batch;
              return item.batch;
            },
            isCancelled: () => !find(),
          });
        } else if (!sent) {
          sent = { message: await postMessage(item), rejected: [] };
        }
        if (!sent || !find()) return;

        this.remove(item);
        this.confirmDelivery(item, sent);
      } catch (error) {
        console.error(error);
        item.status = "failed";
        item.retryable = isTemporary(error);
        // A refused direct chat means a block, by either side. Nobody is told that they
        // are blocked, so the text says as much to both.
        item.refused =
          item.target_user_id !== null &&
          error instanceof ApiError &&
          error.status === 403;
        if (item.refused) {
          item.error = "Not sent. This person can't be contacted.";
        } else if (error instanceof ApiError && !item.retryable) {
          item.error = error.message;
          // The same text gets the same answer. Files are uploaded again, which can help.
          if (item.files.length === 0) {
            item.refused = true;
            item.error =
              error.status === 403
                ? "Not sent. You are not in this group any more."
                : `Not sent: ${error.message}.`;
          }
        }
      }
    },

    confirmDelivery(
      { conversation }: OutboxMessage,
      sent: Omit<DeliveredMessage, "conversation">,
    ) {
      this.delivered.push({ conversation, ...sent });
      this.lastSent = sent.message;
    },
  },
});

function messageType(files: File[]): MessageType {
  if (files.length === 0) return "text";
  const images = files.filter((file) => file.type.startsWith("image/"));
  if (images.length === files.length) return "image";
  return images.length === 0 ? "file" : "mixed";
}

/**
 * Find or create the room of a direct chat that has none on this side. A text is
 * stored together with a new room. `message` is null when the message still has to
 * be sent to the room: files can only be uploaded to a room that exists, and a room
 * that was already there does not take the text.
 */
async function openDirectRoom(
  item: OutboxMessage,
): Promise<{ roomId: string; message: Message | null }> {
  const response = await apiClient.post<
    ApiResponse<string> & { meta?: DirectRoomMeta }
  >(
    "/room/direct",
    {
      target_user_id: item.target_user_id,
      client_request_id: item.client_message_id,
      // The text of a message with files is sent together with the files.
      ...(item.files.length === 0 && {
        message_type: "text",
        content: item.content,
      }),
    },
    { signal: AbortSignal.timeout(SEND_TIMEOUT_MS) },
  );

  const roomId = response.data as string;
  const meta = response.meta;
  const isStored = meta?.message_created || meta?.replayed;
  if (!isStored || !meta?.message_id) return { roomId, message: null };

  return {
    roomId,
    message: {
      id: meta.message_id,
      room_id: roomId,
      sender_id: item.sender_id,
      sender_name: item.sender_name,
      content: item.content,
      message_type: "text",
      timestamp: meta.timestamp ?? item.timestamp,
    },
  };
}

async function postMessage(item: OutboxMessage): Promise<Message> {
  const response = await apiClient.post<ApiResponse<Message>>(
    "/message",
    {
      room_id: item.room_id,
      content: item.content,
      message_type: "text",
      client_message_id: item.client_message_id,
    },
    { signal: AbortSignal.timeout(SEND_TIMEOUT_MS) },
  );
  return response.data as Message;
}
