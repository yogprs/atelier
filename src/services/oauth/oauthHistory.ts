/**
 * Keeps the provider pages out of the Back button after an OAuth sign-in.
 *
 * Signing in leaves this in the tab history: login, provider pages, callback.
 * Going back to a provider page and continuing there always fails, because the
 * backend accepts each `state` once and then redirects to the mobile app.
 */

const START_KEY = "oauth_start_position";

/** Browsers cap the history at 50 entries, and then positions are wrong. */
const MAX_HISTORY_LENGTH = 50;

/** How long to wait for the browser to leave before navigating normally. */
const LEAVE_TIMEOUT_MS = 2000;

/** Position of the current page in the tab history, as stored by vue-router. */
export function historyPosition(): number | null {
  const position: unknown = window.history.state?.position;
  return typeof position === "number" ? position : null;
}

/** Remember the page that starts OAuth. The value survives in this tab only. */
export function rememberOAuthStart(): void {
  try {
    const position = historyPosition();
    if (position === null) sessionStorage.removeItem(START_KEY);
    else sessionStorage.setItem(START_KEY, String(position));
  } catch {
    // Storage can be blocked. Sign-in still works, only without the rewind.
  }
}

/**
 * Go back to the page that started OAuth, which moves the provider pages from
 * Back to Forward. With a session stored, the router guard replaces that page
 * with the chats.
 *
 * Returns false when the position is unknown, and then nothing has happened.
 * `onStuck` runs if the browser does not leave this page.
 *
 * @param callbackPosition - Position of the callback page
 */
export function returnToOAuthStart(
  callbackPosition: number | null,
  onStuck: () => void,
): boolean {
  let stored: string | null = null;
  try {
    stored = sessionStorage.getItem(START_KEY);
    sessionStorage.removeItem(START_KEY);
  } catch {
    return false;
  }

  if (stored === null || callbackPosition === null) return false;
  if (window.history.length >= MAX_HISTORY_LENGTH) return false;

  const steps = callbackPosition - Number(stored);
  if (!Number.isInteger(steps) || steps <= 0) return false;

  const timer = window.setTimeout(onStuck, LEAVE_TIMEOUT_MS);
  window.addEventListener("pagehide", () => window.clearTimeout(timer), {
    once: true,
  });
  window.history.go(-steps);
  return true;
}
