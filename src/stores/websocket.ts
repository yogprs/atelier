import { defineStore } from "pinia";
import { markRaw } from "vue";
import { appConfig } from "@/config";
import { refreshSession } from "@/services/auth/refreshService";
import { getAccessToken } from "@/services/auth/tokenService";
import { isTokenExpired } from "@/utils/jwt";
import { useAuthStore } from "./auth";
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

      let token = getAccessToken();
      if (!token) return;

      // A failed handshake does not tell the browser it was a 401, so an
      // expired token has to be replaced before connecting.
      if (isTokenExpired(token, 30)) {
        const result = await refreshSession();
        if (attempt !== attemptId) return;

        if (result.status === "rejected") {
          await useAuthStore().logout();
          return;
        }
        if (result.status === "unavailable") {
          this.scheduleReconnect();
          return;
        }
        token = result.accessToken;
      }

      const socket = markRaw(new WebSocket(`${WS_BASE_URL}/ws?token=${token}`));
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

        const msg: BroadcastMessage = {
          room_id: parsed?.room_id,
          // Messages have a message_type, changes to a room only a type.
          type: parsed?.message_type ?? parsed?.type ?? "",
          title: parsed?.title,
          body: parsed?.content,
          sender_id: parsed?.sender_id,
          sender_name: parsed?.sender_name,
          message_id: parsed?.id,
          data: parsed,
          timestamp: parsed?.timestamp || Date.now(),
          attachments: parsed?.attachments || [],
          files: parsed?.files,
        };

        this.lastMessage = msg;
        this.triggerUpdate++;
      };

      // Errors are always followed by close, which handles the retry. The event
      // is not logged because it carries the socket URL, including the token.
      socket.onclose = () => {
        // A replaced socket that finishes closing must not touch the new one.
        if (this.socket !== socket) return;
        this.isConnected = false;
        this.socket = null;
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
