import apiClient, { ApiError, getErrorReason } from "@/lib/apiClient";

export type ReportType = "user" | "message" | "group";

export const REPORT_REASONS = [
  { value: "spam", label: "Spam" },
  { value: "fraud", label: "Scam or impersonation" },
  { value: "harassment", label: "Harassment or bullying" },
  { value: "sexual", label: "Sexual content" },
  { value: "violence", label: "Threats or violence" },
  { value: "child_safety", label: "Harm to a child" },
  { value: "other", label: "Something else" },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]["value"];

export const MAX_REPORT_NOTE = 1000;

export const reasonLabel = (reason: string): string =>
  REPORT_REASONS.find(({ value }) => value === reason)?.label ?? reason;

/** The same in the middle of a sentence. Null when it does not say anything there. */
export const reasonInText = (reason?: string | null): string | null =>
  reason && reason !== "other" ? reasonLabel(reason).toLowerCase() : null;

/** The server adds a copy of the messages, so they are not sent from here. */
export const sendReport = (report: {
  target_type: ReportType;
  target_id: string;
  /** The chat a person is reported from. Without it, the direct chat with them. */
  room_id?: string;
  reason: ReportReason;
  note: string;
  /** The same for every try, so that a lost answer does not make a second report. */
  client_report_id: string;
}) => apiClient.post("/reports", report);

const MISSING: Record<ReportType, string> = {
  user: "This person is no longer available.",
  message: "This message is no longer available.",
  group: "This group is no longer available.",
};

/** Why a report was not received, in words for the person who sent it. */
export function reportErrorText(error: unknown, type: ReportType): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return "You are no longer in this group.";
    if (error.status === 404) return MISSING[type];
    // The limit for all requests answers the same, but says how long to wait.
    if (error.status === 429 && !error.body?.retry_after) {
      return "You have sent many reports today. Please try again tomorrow.";
    }
    if (error.status === 429) return "Too many requests. Try again shortly.";
  }
  return getErrorReason(error);
}
