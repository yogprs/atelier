import type { UserInfo } from "@/types/general";

/**
 * Who is signed in, for all tabs of this browser. JavaScript cannot read the cookies
 * of the session, and the tabs share them: a tab that still shows someone else would
 * act in the name of the new user.
 */
const SESSION_USER_KEY = "session_user";

/** The user this tab shows. */
let shownUserId: string | null = null;

export function saveSessionUser(user: UserInfo): void {
  try {
    localStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
    shownUserId = user.user_id;
  } catch {
    // Storage can be full or blocked. Then this tab does not follow the others.
    shownUserId = null;
  }
}

export function clearSessionUser(): void {
  shownUserId = null;
  try {
    localStorage.removeItem(SESSION_USER_KEY);
  } catch {
    // Nothing was stored.
  }
}

export function readSessionUser(): UserInfo | null {
  try {
    const user = JSON.parse(localStorage.getItem(SESSION_USER_KEY) ?? "null");
    return user?.user_id ? user : null;
  } catch {
    return null;
  }
}

/** True when another tab signed out, or signed in as someone else. */
export function isSessionReplaced(): boolean {
  return shownUserId !== null && readSessionUser()?.user_id !== shownUserId;
}
