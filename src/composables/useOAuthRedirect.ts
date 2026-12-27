import { onMounted, onUnmounted, ref } from "vue";
import { readSessionUser } from "@/services/auth/sessionUser";
import { rememberOAuthStart } from "@/services/oauth/oauthHistory";
import { startOAuth } from "@/services/oauth/oauthService";
import type { OAuthProvider } from "@/types/oauth";

/** Start OAuth once, and keep track of the provider while the page unloads. */
export function useOAuthRedirect() {
  const redirectingTo = ref<OAuthProvider | null>(null);

  const redirectTo = (provider: OAuthProvider): void => {
    if (redirectingTo.value) return;
    redirectingTo.value = provider;
    rememberOAuthStart();
    startOAuth(provider);
  };

  // The Back button can restore this page from memory with its old state,
  // which would leave the buttons disabled. If the user has signed in since,
  // load the page again so the router guard opens the chats. The store does not
  // know yet, because it was restored with the page.
  const reset = (event: PageTransitionEvent) => {
    if (!event.persisted) return;
    if (readSessionUser()) window.location.reload();
    else redirectingTo.value = null;
  };

  onMounted(() => window.addEventListener("pageshow", reset));
  onUnmounted(() => window.removeEventListener("pageshow", reset));

  return { redirectingTo, redirectTo };
}
