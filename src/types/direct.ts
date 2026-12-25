export interface CheckDirect {
  found: boolean;
  id: string;
}

/** `meta` of POST /room/direct. */
export interface DirectRoomMeta {
  created: boolean;
  /** This client_request_id was handled before. */
  replayed: boolean;
  /** False when the room already existed: the message was not stored. */
  message_created: boolean;
  message_id?: string;
  timestamp?: string;
}
