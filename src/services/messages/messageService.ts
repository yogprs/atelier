import apiClient, { ApiError, getErrorReason } from "@/lib/apiClient";
import type { ApiResponse } from "@/types/general";
import type { MessageEdit } from "@/types/websocket";

const MINUTE = 60_000;
/** How long after sending a message can be changed. The server has the last word. */
export const EDIT_WINDOW = 15 * MINUTE;
export const DELETE_WINDOW = 48 * 60 * MINUTE;

const TIMEOUT_MS = 20_000;

const LIMITS = {
  edit: "Messages can be edited for 15 minutes after they are sent.",
  delete: "Messages can be deleted for 48 hours after they are sent.",
};

// Both answer with what every other device gets as `message_updated`.

export const editMessage = async (id: string, content: string) =>
  (
    await apiClient.put<ApiResponse<MessageEdit>>(
      `/message/${id}`,
      { content },
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    )
  ).data as MessageEdit;

/** For everyone in the chat. Deleting a message again changes nothing. */
export const deleteMessage = async (id: string) =>
  (
    await apiClient.del<ApiResponse<MessageEdit>>(`/message/${id}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  ).data as MessageEdit;

/** Why a message was not changed, in words for the person who tried. */
export function messageErrorText(
  error: unknown,
  action: keyof typeof LIMITS,
): string {
  if (error instanceof ApiError && error.status === 403) {
    return error.message.includes("no longer")
      ? LIMITS[action]
      : `You can't ${action} this message any more.`;
  }
  return getErrorReason(error);
}
