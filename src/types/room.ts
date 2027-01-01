import type { Message } from "./chatMessage";

export type RoomType = "group" | "direct";

export interface ApiRoom {
  id: string;
  name: string;
  avatar: string;
  room_type: RoomType;
  is_private: boolean;
  created_at: string;
  target_user_id: string;
  target_username: string;
  target_avatar_url: string;
  last_message?: LastMessage | null;
}

export interface RoomMember {
  user_id: string;
  username: string;
  avatar_url: string;
  role: "admin" | "member";
  joined_at: string;
  /** Blocked by the signed-in user. Nobody sees who blocked them. */
  is_blocked?: boolean;
}

export interface RoomDetail {
  id: string;
  name: string;
  description?: string;
  room_type: "group" | "direct";
  avatar: string;
  is_private: boolean;
  created_at: string;
  created_by: string;
  member_count: number;
  members: RoomMember[];
}

export interface LastMessage {
  id: string;
  content: string;
  user_id: string;
  user_name: string;
  message_type: string;
  timestamp: string;
  /** Removed for everyone. The content says so. */
  deleted?: boolean;
}

export type DirectRoomStore = {
  rooms: ApiRoom[];
  setRoom: (rooms: ApiRoom[]) => void;
  clearRoom: () => void;
};

export interface RoomMessage {
  messages: Message[];
  Has_more: boolean;
  next_cursor: string | null;
  has_more?: boolean;
  /** The number of the room just before the messages were read. */
  last_change: number;
  /** Only with `after_change`: where to continue. */
  next_after_change?: number;
  error?: string;
}

export interface BodyCreateGroup {
  name: string;
  description?: string;
  room_type: "group";
  is_private: boolean;
  members: string[];
}
