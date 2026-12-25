import apiClient, { ApiError } from "@/lib/apiClient";
import type { Message } from "@/types/chatMessage";
import type { ApiResponse } from "@/types/general";
import type { DirectRoomMeta } from "@/types/direct";
import { defineStore } from "pinia";
import { useRoomStore } from "./room";

const SEND_TIMEOUT_MS = 20_000;

/** A text message that the server has not confirmed yet. */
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
}

interface OutboxState {
  items: OutboxMessage[];
  /** Stored messages, waiting for the open chat to show them. */
  delivered: { conversation: string; message: Message }[];
  /** Text typed but not sent, by conversation. */
  drafts: Record<string, string>;
}

/** The last delivery of each conversation, so messages keep their order. */
const queues = new Map<string, Promise<void>>();

const isTemporary = (error: unknown): boolean =>
  !(error instanceof ApiError) ||
  error.status >= 500 ||
  error.status === 408 ||
  error.status === 429;

/**
 * Sends text messages independently of the open chat. Every message carries its
 * own recipient, so switching chats cannot redirect it, and it stays here as
 * failed until the server has stored it.
 */
export const useOutboxStore = defineStore("outbox", {
  state: (): OutboxState => ({ items: [], delivered: [], drafts: {} }),

  actions: {
    send(message: {
      conversation: string;
      roomId: string | null;
      targetUserId: string | null;
      senderId: string;
      senderName: string;
      content: string;
    }) {
      const id = crypto.randomUUID();
      this.items.push({
        id,
        client_message_id: id,
        conversation: message.conversation,
        room_id: message.roomId ?? "",
        target_user_id: message.targetUserId,
        sender_id: message.senderId,
        sender_name: message.senderName,
        content: message.content,
        message_type: "text",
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
      this.enqueue(id, item.conversation);
    },

    /** Call when the connection is back. */
    retryAll() {
      for (const item of this.items) if (item.retryable) this.retry(item.id);
    },

    takeDelivered(conversation: string): Message[] {
      const taken = this.delivered.filter(
        (d) => d.conversation === conversation,
      );
      if (taken.length > 0) {
        this.delivered = this.delivered.filter(
          (d) => d.conversation !== conversation,
        );
      }
      return taken.map((d) => d.message);
    },

    setDraft(conversation: string, text: string) {
      this.drafts[conversation] = text;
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
        let message: Message | null = null;

        if (!item.room_id) {
          const first = await startDirectRoom(item);
          if (!find()) return;
          item.room_id = first.roomId;
          message = first.message;
        }
        message ??= await postMessage(item);
        if (!find()) return;

        const { conversation, room_id } = item;
        this.items = this.items.filter((i) => i.id !== id);
        for (const other of this.items) {
          if (other.conversation === conversation) other.room_id = room_id;
        }
        this.delivered.push({ conversation, message });
        useRoomStore().setUpdated(true, "message");
      } catch (error) {
        console.error(error);
        item.status = "failed";
        item.retryable = isTemporary(error);
      }
    },
  },
});

/**
 * Create the room together with its first message. When the other person was
 * first, the room already exists and the server does not store the message, so
 * `message` is null and it still has to be sent to that room.
 */
async function startDirectRoom(
  item: OutboxMessage,
): Promise<{ roomId: string; message: Message | null }> {
  const response = await apiClient.post<
    ApiResponse<string> & { meta?: DirectRoomMeta }
  >(
    "/room/direct",
    {
      target_user_id: item.target_user_id,
      message_type: "text",
      content: item.content,
      client_request_id: item.client_message_id,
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
