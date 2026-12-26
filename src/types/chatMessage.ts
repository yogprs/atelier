import type { RoomDetail } from "./room";
import type { User } from "./user";

export interface ChatMessageProps {
  /** `conversationKey` of this chat. Also use it as the component key. */
  conversation: string;
  /** Null while a direct chat has no room yet. */
  idRoom: string | null;
  idUser: string | null;
}

export type RoomDetailHeader = Pick<
  RoomDetail,
  "id" | "avatar" | "members" | "room_type" | "name" | "member_count"
>;

export type UserDetailHeader = Pick<User, "id" | "username" | "avatar">;

/** `mixed` is a message with both images and other files. */
export type MessageType = "system" | "text" | "image" | "file" | "mixed";

export interface ChatHeaderProps {
  data: RoomDetailHeader | UserDetailHeader;
}

export interface Message {
  id: string;
  room_id: string;
  sender_id: string;
  sender_name: string;
  content: string;
  message_type: MessageType;
  timestamp: string;
  attachments?: string[];
  client_message_id?: string;
  /** Only on messages that the server has not stored. */
  status?: "sending" | "failed";
  /** The files behind `attachments`, also only before the server has them. */
  files?: File[];
  /** Why sending failed, when trying again will not simply help. */
  error?: string;
}

export interface PendingMessage {
  id: string;
  sender_id: string;
  sender_name: string;
  message_type: "image";
  content: string;
  attachments: string[];
  files: File[];
  timestamp: string;
  status: "pending" | "failed" | "sent";
}
