import type { RoomDetail } from "./room";
import type { Person } from "./user";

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

export type UserDetailHeader = Pick<Person, "id" | "username" | "avatar">;

/** `mixed` is a message with both images and other files. */
export type MessageType = "system" | "text" | "image" | "file" | "mixed";

export interface ChatHeaderProps {
  data: RoomDetailHeader | UserDetailHeader;
}

/** What is known about the file behind an attachment link. */
export interface AttachmentFile {
  name: string;
  /** Media type, such as image/png. */
  type: string;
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
  /** The files of `attachments`, in the same order. */
  files?: AttachmentFile[];
  client_message_id?: string;
  /** The number it got in its room when it was sent or last edited. */
  change?: number;
  /** When the sender last changed the text. */
  edited_at?: string;
  /** Removed for everyone. The content says so, and there are no files. */
  deleted?: boolean;
  /** Who removed it: the sender, or an admin of the group. */
  deleted_by?: string;
  /** Only on messages that the server has not stored. */
  status?: "sending" | "failed";
  /** Why sending failed, when trying again will not simply help. */
  error?: string;
  /** The server will never take it, so trying again is not offered. */
  refused?: boolean;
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
