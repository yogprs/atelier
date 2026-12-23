import { appConfig } from "@/config";
import type { RefreshTokenResponse } from "../../types/general";
import { decodeJwtPayload } from "../../utils/jwt";
import { clearTokens, getRefreshToken, saveTokens } from "./tokenService";

/** Refresh lives at the API origin, outside the /api base used by REST calls. */
const REFRESH_URL = `${appConfig.API_ORIGIN}/api/users/refresh`;

/**
 * - `ok`: new tokens are stored.
 * - `rejected`: the server refused the refresh token. The session is over.
 * - `unavailable`: offline, timeout, 429, or 5xx. The stored tokens are kept,
 *   so the caller should fail only its own request and may try again later.
 */
export type RefreshResult =
  | { status: "ok"; accessToken: string }
  | { status: "rejected" }
  | { status: "unavailable" };

let inFlight: Promise<RefreshResult> | null = null;

/**
 * Refresh the stored session. Concurrent callers share one request.
 *
 * Uses raw fetch instead of apiClient to avoid a circular dependency
 * (apiClient uses this service on 401).
 */
export function refreshSession(): Promise<RefreshResult> {
  inFlight ??= requestRefresh().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function requestRefresh(): Promise<RefreshResult> {
  const usedToken = getRefreshToken();
  if (!usedToken) return { status: "rejected" };

  try {
    const response = await fetch(REFRESH_URL, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${usedToken}`,
      },
      signal: AbortSignal.timeout(appConfig.DEFAULT_TIMEOUT),
    });

    if (response.status === 400 || response.status === 401) {
      // Another login may have replaced the tokens while this was in flight.
      if (getRefreshToken() !== usedToken) return { status: "unavailable" };
      clearTokens();
      return { status: "rejected" };
    }

    if (!response.ok) return { status: "unavailable" };

    const data: RefreshTokenResponse = await response.json();
    if (!data.token) return { status: "unavailable" };

    // Do not bring back a session that was logged out or replaced meanwhile.
    if (!belongsToSameUser(getRefreshToken(), usedToken)) {
      return { status: "unavailable" };
    }

    saveTokens(data.token, data.refresh_token);
    return { status: "ok", accessToken: data.token };
  } catch {
    return { status: "unavailable" };
  }
}

function belongsToSameUser(current: string | null, used: string): boolean {
  if (!current) return false;
  if (current === used) return true;
  // Another tab may have refreshed the same user's session.
  const userId = decodeJwtPayload(current)?.user_id;
  return !!userId && userId === decodeJwtPayload(used)?.user_id;
}
