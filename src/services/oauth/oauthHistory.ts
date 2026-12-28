/**
 * Keeps the provider pages out of the Back button after an OAuth sign-in.
 *
 * Signing in leaves this in the tab history: login, provider pages, callback.
 * Going back to a provider page and continuing there always fails, because the
 * backend accepts each `state` once.
 */

const START_KEY = "oauth_start_length";

/** Browsers cap the history at 50 entries, and then its length tells nothing. */
const MAX_HISTORY_LENGTH = 50;

/** How long to wait for the browser to leave before navigating normally. */
const LEAVE_TIMEOUT_MS = 2000;

/**
 * Open the provider in a new history entry, and remember where that entry is. The
 * value survives in this tab only.
 *
 * A page cannot ask for its place in the history. Only right after adding an entry
 * the length tells it, because that entry is the last one. So add one here, and let
 * the provider take it over. The position that vue-router stores is not enough: it
 * is a guess, and wrong in a tab that the browser has restored.
 */
export function openProvider(url: string): void {
  window.history.pushState(window.history.state, "");
  try {
    sessionStorage.setItem(START_KEY, String(window.history.length));
  } catch {
    // Storage can be blocked. Sign-in still works, only without the rewind.
  }
  window.location.replace(url);
}

/**
 * Go back to the page that started OAuth, which moves the provider pages from
 * Back to Forward. With a session stored, the router guard replaces that page
 * with the chats. Only call this on the callback page, the last entry.
 *
 * Returns false when the way back is unknown, and then nothing has happened.
 * `onStuck` runs if the browser does not leave this page.
 */
export function returnToOAuthStart(onStuck: () => void): boolean {
  let stored: string | null = null;
  try {
    stored = sessionStorage.getItem(START_KEY);
    sessionStorage.removeItem(START_KEY);
  } catch {
    return false;
  }

  if (stored === null) return false;
  if (window.history.length >= MAX_HISTORY_LENGTH) return false;

  // The provider came right after the page that started, so one more step.
  const steps = window.history.length - Number(stored) + 1;
  if (!Number.isInteger(steps) || steps <= 0) return false;

  const timer = window.setTimeout(onStuck, LEAVE_TIMEOUT_MS);
  window.addEventListener("pagehide", () => window.clearTimeout(timer), {
    once: true,
  });
  window.history.go(-steps);
  return true;
}
