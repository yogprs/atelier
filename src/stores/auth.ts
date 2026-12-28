import { defineStore } from "pinia";
import router from "@/router";
import { appConfig } from "../config";
import apiClient, { setSessionExpiredCallback } from "../lib/apiClient";
import {
  changeSession,
  refreshSession,
  setRefreshedCallback,
} from "../services/auth/refreshService";
import {
  clearSessionUser,
  isSessionReplaced,
  readSessionUser,
  saveSessionUser,
} from "../services/auth/sessionUser";
import type { WebSession } from "../types/auth";
import type { AuthSession } from "../types/general";
import { useOutboxStore } from "./outbox";
import { useRoomStore } from "./room";
import { useProfileStore } from "./profile";
import { useWebSocketStore } from "./websocket";

interface AuthState {
  session: AuthSession | null;
  loading: boolean;
}

/** Shared by every init() caller, so the session is restored only once. */
let initPromise: Promise<void> | null = null;

/** Drop everything that belongs to the current user besides the session. */
function resetUserState(): void {
  useWebSocketStore().disconnect();
  useRoomStore().$reset();
  useProfileStore().$reset();
  useOutboxStore().clear();
}

export const useAuthStore = defineStore("auth", {
  state: (): AuthState => ({
    session: null,
    loading: true,
  }),

  getters: {
    isAuthenticated: (state) => !!state.session,

    user: (state) => state.session?.user ?? null,
  },

  actions: {
    /**
     * Ask the server on app startup who is signed in: the cookies cannot be read.
     * Navigation is left to the router guard.
     */
    async restoreSession(): Promise<void> {
      try {
        const result = await refreshSession();

        if (result === "rejected") {
          clearSessionUser();
        } else if (result === "unavailable") {
          // Nobody said that the user is signed out. Requests made later will try
          // to refresh again.
          const user = readSessionUser();
          if (user) this.keep({ user, expires_in: 0 });
        }
      } finally {
        this.loading = false;
      }
    },

    keep({ user, expires_in }: WebSession): void {
      this.session = { user, expiresAt: Date.now() + expires_in * 1000 };
      saveSessionUser(user);
    },

    /** Call after a successful login, with the answer of the server. */
    async login(session: WebSession): Promise<void> {
      // OAuth can finish while another user is still signed in on this tab.
      resetUserState();
      this.keep(session);
    },

    /**
     * Sign out. Only the server can remove the cookies, so this is false when it
     * could not be reached: the user is still signed in then.
     */
    async logout(): Promise<boolean> {
      try {
        await changeSession((signal) =>
          apiClient.post("/users/logout?platform=web", undefined, {
            skipAuth: true,
            signal,
          }),
        );
      } catch (error) {
        console.error(error);
        return false;
      }

      await this.endSession();
      return true;
    },

    /**
     * Sign out on every device. False when nothing was signed out, or when this
     * session was over before.
     */
    async logoutEverywhere(): Promise<boolean> {
      try {
        // Not in changeSession: this can need a refresh, which would wait for it.
        // A refresh that answers late brings back nothing, its session is over.
        await apiClient.post("/users/logout-all?platform=web", undefined, {
          signal: AbortSignal.timeout(appConfig.DEFAULT_TIMEOUT),
        });
      } catch (error) {
        console.error(error);
        return false;
      }

      await this.endSession();
      return true;
    },

    /** Forget the user and go to the login page, when the session is over. */
    async endSession(): Promise<void> {
      resetUserState();
      clearSessionUser();
      this.session = null;
      await router.push("/auth/login");
    },

    /**
     * Restore the session, and keep following it: apiClient tells when it is over,
     * and other tabs when the user has changed. Repeated calls share the first run.
     */
    init(): Promise<void> {
      initPromise ??= (() => {
        setSessionExpiredCallback(() => void this.endSession());

        setRefreshedCallback((session) => {
          const shown = this.session?.user.user_id;
          if (shown && shown !== session.user.user_id) {
            // Another tab signed in as someone else.
            window.location.reload();
            return false;
          }
          this.keep(session);
          return true;
        });

        const follow = () => {
          if (isSessionReplaced()) window.location.reload();
        };
        window.addEventListener("storage", follow);
        // A page restored by the Back button has missed the event.
        window.addEventListener("pageshow", follow);

        return this.restoreSession();
      })();
      return initPromise;
    },
  },
});
