import { defineStore } from "pinia";
import router from "@/router";
import { setSessionExpiredCallback } from "../lib/apiClient";
import { refreshSession } from "../services/auth/refreshService";
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  saveTokens,
} from "../services/auth/tokenService";
import type { AuthSession } from "../types/general";
import { extractUserInfo, isTokenExpired } from "../utils/jwt";
import { useOutboxStore } from "./outbox";
import { useRoomStore } from "./room";
import { useWebSocketStore } from "./websocket";

interface AuthState {
  session: AuthSession | null;
  loading: boolean;
}

/** Shared by every init() caller, so the session is restored only once. */
let initPromise: Promise<void> | null = null;

/** Drop everything that belongs to the current user besides the tokens. */
function resetUserState(): void {
  useWebSocketStore().disconnect();
  useRoomStore().$reset();
  useOutboxStore().$reset();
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
     * Restore session from stored tokens on app startup.
     * If the access token is expired, attempts to refresh it.
     * Navigation is left to the router guard.
     */
    async restoreSession(): Promise<void> {
      try {
        const storedToken = getAccessToken();

        if (
          getRefreshToken() &&
          (!storedToken || isTokenExpired(storedToken, 30))
        ) {
          // When the server cannot be reached the tokens stay in storage, and
          // requests made later will try to refresh again.
          await refreshSession();
        } else if (storedToken && isTokenExpired(storedToken)) {
          clearTokens();
        }

        // Read again: a refresh or a login may have replaced the token.
        const accessToken = getAccessToken();
        const user = accessToken ? extractUserInfo(accessToken) : null;
        if (accessToken && !user) clearTokens();

        this.session = user ? { user } : null;
      } finally {
        this.loading = false;
      }
    },

    /**
     * Call after successful login.
     * Saves tokens, decodes JWT, and sets session state.
     *
     * @param accessToken - The access token from the backend (field: "token")
     * @param refreshToken - The refresh token from the backend (field: "refresh_token")
     */
    async login(accessToken: string, refreshToken?: string): Promise<void> {
      const user = extractUserInfo(accessToken);
      if (!user) {
        throw new Error("Could not decode user info from token");
      }

      // OAuth can finish while another user is still signed in on this tab.
      resetUserState();
      clearTokens();
      saveTokens(accessToken, refreshToken);
      this.session = { user };
    },

    /**
     * Clear all tokens and user state. Also used when the session expires.
     *
     * POST /users/logout is not called on purpose: without an fcm_token the
     * backend disables push on all of the user's devices, phones included.
     */
    async logout(): Promise<void> {
      resetUserState();
      clearTokens();
      this.session = null;
      await router.push("/auth/login");
    },

    /**
     * Restore the session and let apiClient force a logout when the server
     * rejects the refresh token. Repeated calls share the first run.
     */
    init(): Promise<void> {
      initPromise ??= (() => {
        setSessionExpiredCallback(() => void this.logout());
        return this.restoreSession();
      })();
      return initPromise;
    },
  },
});
