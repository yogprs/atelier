import type { AttachmentFile, Message } from "./chatMessage";

export interface BroadcastMessage {
  room_id: string;
  type: string;
  title?: string;
  body?: string;
  sender_id?: string;
  sender_name?: string;
  message_id?: string;
  change?: number;
  data?: any;
  timestamp?: number | string;
  attachments?: string[];
  files?: AttachmentFile[];
}

export interface WsIncomingMessage {
  id?: string; // `json:"id"` — from MessageResponse
  room_id: string; // `json:"room_id"`
  content?: string; // `json:"content"`
  message_type?: "text" | "image" | "file" | "mixed"; // `json:"message_type"`
  sender_id?: string;
  sender_name?: string; // `json:"sender_name,omitempty"`
  reply_to?: string | null; // `json:"reply_to,omitempty"` (UUID as string)
  message_id?: string;
  change?: number; // `json:"change"` — from MessageResponse
  /**
   * new_room has the ApiRoom as its data. room_updated and room_removed only have a
   * room_id. message.ack has a MessageAck and message_updated a MessageEdit.
   * relation_updated has no room, and a RelationUpdate. account_notice has nothing.
   */
  type?: string;
  body?: string;
  title?: string;
  data?: WsIncomingMessage | string | null;
  timestamp?: number | string; // number for epoch, string for ISO (time.Time)
  attachments?: string[]; // `json:"attachments,omitempty"` — from MessageResponse
  files?: AttachmentFile[]; // `json:"files,omitempty"` — from MessageResponse
}

/** A message of this user was stored. Every tab hears about it. */
export interface MessageAck {
  room_id: string;
  client_message_id?: string;
  message_id: string;
  timestamp: string;
  change: number;
}

/** Someone changed the text of a message, or deleted it for everyone. */
export interface MessageEdit
  extends Pick<
    Message,
    | "id"
    | "room_id"
    | "content"
    | "message_type"
    | "edited_at"
    | "deleted"
    | "deleted_by"
  > {
  change: number;
}

export interface WebSocketState {
  lastMessage: BroadcastMessage | null;
  triggerUpdate: number;
  isConnected: boolean;
  /** Increases when events may have been missed, mostly after a reconnect. */
  reconnectCount: number;
  /** Increases when there is a notice to load. */
  noticeCount: number;
  socket: WebSocket | null;
}
