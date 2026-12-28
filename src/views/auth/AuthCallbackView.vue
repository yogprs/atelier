<script setup lang="ts">
import { returnToOAuthStart } from "@/services/oauth/oauthHistory";
import {
  exchangeOAuthCode,
  oauthErrorFrom,
  oauthErrorMessage,
} from "@/services/oauth/oauthService";
import { useAuthStore } from "@/stores/auth";
import { useWebSocketStore } from "@/stores/websocket";
import type { WebSession } from "@/types/auth";
import { Icon } from "@iconify/vue";
import { Button, ProgressSpinner } from "primevue";
import { onMounted, onUnmounted, ref } from "vue";
import { useRouter } from "vue-router";

const router = useRouter();
const auth = useAuthStore();
const websocket = useWebSocketStore();

const status = ref<"processing" | "error">("processing");
const errorMessage = ref("");

let handled = false;

/** Drop the one-time code from the address bar and history. */
const clearCallbackParams = () => {
  window.history.replaceState({}, document.title, window.location.pathname);
};

/** A session can exist here when a sign-in that worked is opened again. */
const openExistingSession = async () => {
  await auth.init();
  if (!auth.isAuthenticated) return false;
  await router.replace("/app/chats");
  return true;
};

const fail = async (code: string | null, message?: string | null) => {
  // What the server says to everything that was already used. The first time may
  // have worked: the provider can send the browser here twice for one sign-in.
  const used = code === "oauth_failed" || code === "invalid_code";
  if (used && (await openExistingSession())) return;

  status.value = "error";
  errorMessage.value = oauthErrorMessage(code, message);
};

const finishSignIn = async (session: WebSession) => {
  await auth.login(session);

  const openChats = () => {
    websocket.connect();
    return router.replace("/app/chats");
  };
  if (returnToOAuthStart(openChats)) return;
  await openChats();
};

// The Forward button can restore this page from memory while it still says
// "Signing you in". Nothing is running anymore, so load it again.
const reloadIfUnfinished = (event: PageTransitionEvent) => {
  if (event.persisted && status.value === "processing") {
    window.location.reload();
  }
};
onMounted(() => window.addEventListener("pageshow", reloadIfUnfinished));
onUnmounted(() => window.removeEventListener("pageshow", reloadIfUnfinished));

onMounted(async () => {
  if (handled) return;
  handled = true;

  const params = new URLSearchParams(window.location.search);
  const error = params.get("error")?.trim() || null;
  const errorDetail = params.get("message");
  const code = params.get("code")?.trim() || null;

  // `redirect` is a mobile route (for example /(tabs)/chats). The web callback
  // intentionally ignores it and always continues to /app/chats.

  // The callback URL can contain a single-use credential or a mobile redirect
  // hint. Strip everything before waiting on the network so nothing stays in
  // browser history.
  clearCallbackParams();

  if (error) {
    await fail(error, errorDetail);
    return;
  }

  if (!code) {
    // A callback that was already handled, opened again from the history.
    if (await openExistingSession()) return;
    await fail("missing_code");
    return;
  }

  try {
    const session = await exchangeOAuthCode(code);

    if (!session?.user) {
      await fail("exchange_failed");
      return;
    }

    await finishSignIn(session);
  } catch (err) {
    const parsed = oauthErrorFrom(err);
    await fail(parsed.code, parsed.message);
  }
});
</script>

<template>
  <div class="w-full min-h-screen flex items-center justify-center px-6">
    <div
      class="w-full max-w-md bg-neutral-white border border-neutral-border rounded-2xl shadow-xl p-8 flex flex-col items-center text-center gap-5"
    >
      <template v-if="status === 'processing'">
        <ProgressSpinner
          aria-label="Signing in"
          stroke-width="12"
          animation-duration=".6s"
          style="width: 48px; height: 48px"
          :pt="{
            circle: { class: 'stroke-primary-base!' },
            circleTrack: { style: { stroke: 'var(--color-neutral-border)' } },
          }"
        />
        <div class="flex flex-col gap-1">
          <h1 class="text-xl font-semibold text-primary-base">
            Signing you in
          </h1>
          <p class="text-sm text-neutral-textMuted">
            Finishing authentication with your provider.
          </p>
        </div>
      </template>

      <template v-else>
        <div
          class="size-14 rounded-full bg-red-50 text-error flex items-center justify-center"
        >
          <Icon icon="material-symbols:error-outline" class="size-8" />
        </div>
        <div class="flex flex-col gap-1">
          <h1 class="text-xl font-semibold text-primary-base">
            Sign-in failed
          </h1>
          <p class="text-sm text-neutral-textMuted">{{ errorMessage }}</p>
        </div>
        <Button
          label="Back to login"
          class="w-full bg-primary! border-primary! hover:bg-primary-light!"
          @click="router.replace('/auth/login')"
        />
      </template>
    </div>
  </div>
</template>
