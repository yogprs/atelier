import type { AttachmentFile } from "./chatMessage";

export interface BroadcastMessage {
  room_id: string;
  type: string;
  title?: string;
  body?: string;
  sender_id?: string;
  sender_name?: string;
  message_id?: string;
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
  /**
   * new_room, room_updated or room_removed, with only a room_id. relation_updated has
   * no room, and a RelationUpdate as its data. account_notice has neither.
   */
  type?: string;
  body?: string;
  title?: string;
  data?: WsIncomingMessage | string | null;
  timestamp?: number | string; // number for epoch, string for ISO (time.Time)
  attachments?: string[]; // `json:"attachments,omitempty"` — from MessageResponse
  files?: AttachmentFile[]; // `json:"files,omitempty"` — from MessageResponse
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
