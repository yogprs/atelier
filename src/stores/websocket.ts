import { defineStore } from "pinia";
import { markRaw } from "vue";
import { appConfig } from "@/config";
import { refreshSession } from "@/services/auth/refreshService";
import { useAuthStore } from "./auth";
import { useRelationStore, type RelationUpdate } from "./relation";
import type {
  BroadcastMessage,
  WebSocketState,
  WsIncomingMessage,
} from "@/types/websocket";

const WS_BASE_URL = appConfig.API_ORIGIN.replace(/^https:/, "wss:").replace(
  /^http:/,
  "ws:",
);

const MAX_RETRY_DELAY = 30_000;
/** A connection has to live this long before the retry delay starts over. */
const STABLE_AFTER = 10_000;
/** Refresh a session that ends this soon before connecting with it. */
const SESSION_LEEWAY = 30_000;
/** The server closes a connection with this code when its session has ended. */
const SESSION_ENDED = 1008;

let retryTimer: ReturnType<typeof setTimeout> | undefined;
let retries = 0;
/** Changes on every connect() and disconnect(), so older attempts can stop. */
let attemptId = 0;

export const useWebSocketStore = defineStore("websocket", {
  state: (): WebSocketState => ({
    socket: null,

    lastMessage: null,
    triggerUpdate: 0,

    isConnected: false,
    reconnectCount: 0,
    noticeCount: 0,
  }),

  actions: {
    async connect(): Promise<void> {
      if (
        this.socket &&
        (this.socket.readyState === WebSocket.OPEN ||
          this.socket.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }

      clearTimeout(retryTimer);
      const attempt = ++attemptId;

      const auth = useAuthStore();
      if (!auth.session) return;

      // A failed handshake does not tell the browser it was a 401, so an
      // expired session has to be refreshed before connecting.
      if (auth.session.expiresAt < Date.now() + SESSION_LEEWAY) {
        const result = await refreshSession();
        if (attempt !== attemptId) return;

        if (result === "rejected") {
          await auth.endSession();
          return;
        }
        if (result === "unavailable") {
          this.scheduleReconnect();
          return;
        }
      }

      const socket = markRaw(new WebSocket(`${WS_BASE_URL}/ws`));
      this.socket = socket;
      let openedAt = 0;

      socket.onopen = () => {
        if (this.socket !== socket) return;
        openedAt = Date.now();
        this.isConnected = true;
        // Messages sent while offline are not replayed; views reload on this.
        if (retries > 0) this.reconnectCount++;
      };

      socket.onmessage = (event) => {
        if (this.socket !== socket) return;

        let parsed: WsIncomingMessage;
        try {
          parsed = JSON.parse(event.data);
        } catch {
          // Under load the server can join several events in one frame. Views
          // load what they missed from the API.
          this.reconnectCount++;
          return;
        }

        // Calls ring on every device of the user, but the web cannot take one. Views
        // reload on each event, and a single call sends dozens.
        if (parsed?.type?.startsWith("call")) return;

        // Not about a room, so the views of chats have nothing to load.
        if (parsed?.type === "relation_updated") {
          useRelationStore().publish(parsed.data as unknown as RelationUpdate);
          return;
        }
        if (parsed?.type === "account_notice") {
          this.noticeCount++;
          return;
        }

        const msg: BroadcastMessage = {
          // An ack only names the room in its data.
          room_id:
            parsed?.room_id ?? (parsed?.data as WsIncomingMessage)?.room_id,
          // Messages have a message_type, changes to a room only a type.
          type: parsed?.message_type ?? parsed?.type ?? "",
          title: parsed?.title,
          body: parsed?.content,
          sender_id: parsed?.sender_id,
          sender_name: parsed?.sender_name,
          message_id: parsed?.id,
          change: parsed?.change,
          data: parsed,
          timestamp: parsed?.timestamp || Date.now(),
          attachments: parsed?.attachments || [],
          files: parsed?.files,
        };

        this.lastMessage = msg;
        this.triggerUpdate++;
      };

      // Errors are always followed by close, which handles the retry.
      socket.onclose = ({ code }) => {
        // A replaced socket that finishes closing must not touch the new one.
        if (this.socket !== socket) return;
        this.isConnected = false;
        this.socket = null;
        // Ask the server before connecting again, it would only refuse.
        if (code === SESSION_ENDED && auth.session) auth.session.expiresAt = 0;
        if (openedAt && Date.now() - openedAt > STABLE_AFTER) retries = 0;
        this.scheduleReconnect();
      };
    },

    /** Retry after 1, 2, 4, ... up to 30 seconds, plus up to 50% jitter. */
    scheduleReconnect() {
      const delay = Math.min(1000 * 2 ** retries, MAX_RETRY_DELAY);
      retries++;
      clearTimeout(retryTimer);
      retryTimer = setTimeout(
        () => void this.connect(),
        delay * (1 + Math.random() / 2),
      );
    },

    disconnect() {
      attemptId++;
      clearTimeout(retryTimer);
      retries = 0;

      const socket = this.socket;
      this.socket = null;
      this.isConnected = false;
      this.lastMessage = null;
      socket?.close();
    },

    send(data: Omit<BroadcastMessage, "timestamp">) {
      if (this.socket?.readyState === WebSocket.OPEN) {
        this.socket.send(JSON.stringify(data));
      }
    },

    setLastMessage(msg: BroadcastMessage | null) {
      this.lastMessage = msg;
    },
  },
});
