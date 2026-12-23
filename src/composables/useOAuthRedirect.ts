import { onMounted, onUnmounted, ref } from "vue";
import { startOAuth } from "@/services/oauth/oauthService";
import type { OAuthProvider } from "@/types/oauth";

/** Start OAuth once, and keep track of the provider while the page unloads. */
export function useOAuthRedirect() {
  const redirectingTo = ref<OAuthProvider | null>(null);

  const redirectTo = (provider: OAuthProvider): void => {
    if (redirectingTo.value) return;
    redirectingTo.value = provider;
    startOAuth(provider);
  };

  // The Back button can restore this page from memory with its old state,
  // which would leave the buttons disabled.
  const reset = (event: PageTransitionEvent) => {
    if (event.persisted) redirectingTo.value = null;
  };

  onMounted(() => window.addEventListener("pageshow", reset));
  onUnmounted(() => window.removeEventListener("pageshow", reset));

  return { redirectingTo, redirectTo };
}
