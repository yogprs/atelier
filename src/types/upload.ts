import type { Message } from "./chatMessage";

/** Where and how to upload one file. Send `fields` exactly as received. */
export interface UploadTarget {
  file_name: string;
  object_key: string;
  presigned_url: string;
  method: string;
  fields?: Record<string, string>;
}

/** `data` of POST /message/upload/presign. */
export interface PresignedBatch {
  batch_id: string;
  files: UploadTarget[];
}

/** `data` of POST /message/upload/confirm. */
export interface ConfirmedUpload {
  message: Message;
  /** Files that the server refused. The message is sent without them. */
  failed_files?: { file_name: string; object_key: string; reason: string }[];
}

/** The progress of sending the files of one message. */
export interface UploadBatch {
  /** The server uses it to store the message only once. */
  id: string;
  expiresAt: number;
  files: (UploadTarget & {
    file: File;
    state: "pending" | "uploaded" | "rejected";
  })[];
}
