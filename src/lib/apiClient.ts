import { appConfig } from "@/config";
import { refreshSession } from "../services/auth/refreshService";
import { getAccessToken } from "../services/auth/tokenService";

/**
 * Base URL for the API.
 * Uses VITE_API_BASE_URL env variable, defaults to '' (same origin).
 */
const API_BASE_URL = appConfig.API_URL;

/**
 * Optional callback invoked when both tokens are invalid
 * (the server rejected the refresh token). The auth store can register this to
 * force a logout / redirect to login.
 */
let onSessionExpired: (() => void) | null = null;

/**
 * Register a callback that fires when the session is fully expired
 * (refresh token is invalid). Typically called by the auth store.
 */
export function setSessionExpiredCallback(callback: () => void): void {
  onSessionExpired = callback;
}

/**
 * Custom error class for API errors.
 * Includes the HTTP status code and response body.
 */
export class ApiError extends Error {
  public status: number;
  public body: any;

  constructor(message: string, status: number, body?: any) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

/** Why a request failed, in words that can be shown to the user. */
export function getErrorReason(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : "Could not reach the server. Please try again.";
}

/**
 * RequestConfig extends the standard RequestInit with
 * additional options for our API client.
 */
export interface RequestConfig extends Omit<RequestInit, "body"> {
  /** Skip attaching the Authorization header */
  skipAuth?: boolean;
  /** Request body (will be JSON.stringify'd if it's an object) */
  body?: any;
  /** Custom base URL override */
  baseURL?: string;
}

/**
 * Core fetch wrapper with authentication and token refresh.
 *
 * Features:
 * - Automatically attaches Bearer token from storage
 * - On 401, attempts to refresh the access token
 * - Shares one refresh between concurrent requests
 * - Triggers session expired callback if the refresh token is rejected
 * - Parses JSON responses automatically
 */
async function request<T = any>(
  endpoint: string,
  config: RequestConfig = {},
): Promise<T> {
  const {
    skipAuth = false,
    body,
    baseURL = API_BASE_URL,
    headers: customHeaders,
    ...fetchOptions
  } = config;

  // Build headers
  const headers = new Headers(customHeaders as HeadersInit);

  // Set Content-Type for JSON bodies (unless it's FormData)
  // if (body && !(body instanceof FormData)) {
  //   if (!headers.has("Content-Type")) {
  //     headers.set("Content-Type", "application/json");
  //   }
  // }

  if (
    body !== undefined &&
    !(body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  // console.log(body instanceof FormData);

  // const isMultipart =
  //   body && typeof body === "object" && "_parts" in (body as any);

  // if (!isMultipart) {
  //   headers.set("Content-Type", "application/json");
  // }

  // Attach access token if available and not skipped
  if (!skipAuth) {
    const accessToken = getAccessToken();
    if (accessToken) {
      headers.set("Authorization", `Bearer ${accessToken}`);
    }
  }

  // Build the final fetch options
  const finalOptions: RequestInit = {
    ...fetchOptions,
    headers,
    body:
      body instanceof FormData
        ? body
        : body !== undefined
          ? JSON.stringify(body)
          : undefined,
  };

  const url = `${baseURL}${endpoint}`;

  let response = await fetch(url, finalOptions);

  // Handle 401 — attempt token refresh
  if (response.status === 401 && !skipAuth) {
    const refresh = await refreshSession();

    if (refresh.status === "ok") {
      // Retry the original request with the new token
      headers.set("Authorization", `Bearer ${refresh.accessToken}`);
      finalOptions.headers = headers;
      response = await fetch(url, finalOptions);
    } else if (refresh.status === "rejected") {
      onSessionExpired?.();
      throw new ApiError("Session expired. Please login again.", 401);
    } else {
      // Offline or server trouble: fail this request, keep the session.
      throw new ApiError("Could not reach the server. Please try again.", 503);
    }
  }

  // Handle non-OK responses
  if (!response.ok) {
    let errorBody: any = null;
    try {
      errorBody = await response.json();
    } catch {
      // Response body wasn't JSON
    }
    throw new ApiError(
      errorBody?.message || errorBody?.error || `HTTP ${response.status}`,
      response.status,
      errorBody,
    );
  }

  // Handle 204 No Content
  if (response.status === 204) {
    return undefined as T;
  }

  // Parse JSON response
  return response.json() as Promise<T>;
}

// ─── Convenience Methods ────────────────────────────────────────────────

/**
 * Perform a GET request.
 */
function get<T = any>(endpoint: string, config?: RequestConfig): Promise<T> {
  return request<T>(endpoint, { ...config, method: "GET" });
}

/**
 * Perform a POST request.
 */
function post<T = any>(
  endpoint: string,
  body?: any,
  config?: RequestConfig,
): Promise<T> {
  return request<T>(endpoint, { ...config, method: "POST", body });
}

/**
 * Perform a PUT request.
 */
function put<T = any>(
  endpoint: string,
  body?: any,
  config?: RequestConfig,
): Promise<T> {
  return request<T>(endpoint, { ...config, method: "PUT", body });
}

/**
 * Perform a PATCH request.
 */
function patch<T = any>(
  endpoint: string,
  body?: any,
  config?: RequestConfig,
): Promise<T> {
  return request<T>(endpoint, { ...config, method: "PATCH", body });
}

/**
 * Perform a DELETE request.
 */
function del<T = any>(endpoint: string, config?: RequestConfig): Promise<T> {
  return request<T>(endpoint, { ...config, method: "DELETE" });
}

/**
 * Upload a file via multipart/form-data POST.
 */
function upload<T = any>(
  endpoint: string,
  formData: FormData,
  config?: RequestConfig,
): Promise<T> {
  return request<T>(endpoint, { ...config, method: "POST", body: formData });
}

/**
 * API Client — the main export.
 *
 * Usage:
 *   import { apiClient } from '@/lib/apiClient';
 *
 *   // GET
 *   const users = await apiClient.get<User[]>('/api/users');
 *
 *   // POST
 *   const newUser = await apiClient.post<User>('/api/users', { name: 'John' });
 *
 *   // PUT
 *   await apiClient.put('/api/users/123', { name: 'Jane' });
 *
 *   // DELETE
 *   await apiClient.del('/api/users/123');
 *
 *   // Upload file
 *   const form = new FormData();
 *   form.append('file', file);
 *   await apiClient.upload('/api/upload', form);
 *
 *   // Skip auth (e.g., public endpoints)
 *   const publicData = await apiClient.get('/api/public', { skipAuth: true });
 */
export const apiClient = {
  request,
  get,
  post,
  put,
  patch,
  del,
  upload,
  setSessionExpiredCallback,
} as const;

export default apiClient;
