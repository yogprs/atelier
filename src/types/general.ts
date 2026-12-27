/** The signed-in user, as the server names it with every session. */
export interface UserInfo {
  user_id: string;
  email: string;
  username: string;
}

export interface AuthSession {
  user: UserInfo;
  /** When the session has to be refreshed, in the time of this device. */
  expiresAt: number;
}

/**
 * Generic API response wrapper.
 */
export interface ApiResponse<T = any> {
  data?: T;
  message?: string;
  error?: string;
}

// export enum Message_type {
//   text = "text",
//   file = "file",
//   image = "image",
//   video = "video",
//   err = "error",
//   upload_status = "upload_batch_status",
//   new_room = "new_room",
// }

export type Message_type =
  | "text"
  | "file"
  | "image"
  | "video"
  | "error"
  | "upload_batch_status"
  | "new_room";
