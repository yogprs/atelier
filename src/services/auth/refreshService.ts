import { appConfig } from "@/config";
import type { WebSession } from "@/types/auth";
import { clearOldTokens, getOldRefreshToken } from "./tokenService";

/** Refresh lives at the API origin, outside the /api base used by REST calls. */
const REFRESH_URL = `${appConfig.API_ORIGIN}/api/users/refresh?platform=web`;

/**
 * - `ok`: the cookies are new.
 * - `rejected`: not signed in, or the session is over.
 * - `unavailable`: offline, timeout, 429, or 5xx. The user may still be signed in,
 *   so the caller should fail only its own request and may try again later.
 */
export type RefreshResult = "ok" | "rejected" | "unavailable";

let inFlight: Promise<RefreshResult> | null = null;

/** Returns false when the session cannot be used in this tab. */
let onRefreshed: (session: WebSession) => boolean = () => true;

/** The auth store registers this to keep the user and the end of the session. */
export function setRefreshedCallback(
  callback: (session: WebSession) => boolean,
): void {
  onRefreshed = callback;
}

/**
 * Run a request that changes the cookies of the session, one at a time in all tabs.
 * The last answer decides what the cookies are, so a slow refresh could undo a
 * logout or bring back the previous user.
 *
 * Do not refresh inside of `run`: it would wait for itself.
 */
export function changeSession<T>(
  run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  // The time only counts for the request. Others are waiting for it to end.
  const start = () => run(AbortSignal.timeout(appConfig.DEFAULT_TIMEOUT));
  // Missing in old browsers.
  return navigator.locks
    ? navigator.locks.request("session", start)
    : start();
}

/**
 * Refresh the session. Concurrent callers share one request.
 *
 * Uses raw fetch instead of apiClient to avoid a circular dependency
 * (apiClient uses this service on 401).
 */
export function refreshSession(): Promise<RefreshResult> {
  inFlight ??= changeSession(requestRefresh)
    .catch((): RefreshResult => "unavailable")
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

async function requestRefresh(signal: AbortSignal): Promise<RefreshResult> {
  const oldToken = getOldRefreshToken();

  const response = await fetch(REFRESH_URL, {
    credentials: "include",
    headers: {
      Accept: "application/json",
      // Someone who signed in before the cookies existed stays signed in.
      ...(oldToken && { Authorization: `Bearer ${oldToken}` }),
    },
    signal,
  });

  if (response.status === 401) {
    if (!oldToken) return "rejected";
    clearOldTokens();
    return requestRefresh(signal);
  }
  if (!response.ok) return "unavailable";

  const session: WebSession = await response.json();
  if (!session.user?.user_id) return "unavailable";

  clearOldTokens();
  return onRefreshed(session) ? "ok" : "unavailable";
}
