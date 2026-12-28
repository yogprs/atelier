import apiClient from "@/lib/apiClient";
import type { AttachmentFile, MessageType } from "@/types/chatMessage";
import type { ApiResponse } from "@/types/general";
import type { ReportReason, ReportType } from "./reportService";

/** Reports about a message belong to the person who wrote it. */
export type CaseType = "user" | "group";
export type CaseStatus = "open" | "done";

/** As many as the server puts on one page. */
export const CASES_PER_PAGE = 50;

export interface ReportCase {
  target_type: CaseType;
  target_id: string;
  name: string;
  avatar: string | null;
  /** People. `reports` also counts what they sent more than once. */
  reporters: number;
  reports: number;
  reasons: ReportReason[];
  is_urgent: boolean;
  latest_at: string;
}

/** Null where the account is gone. */
type Who = { id: string; username: string } | null;

export interface CaseMessage {
  id: string;
  sender: Who;
  content: string;
  message_type: MessageType;
  files: (AttachmentFile & { url: string })[];
  sent_at: string;
}

/** The name, about and avatar are those at the time of the report. */
export interface CaseReport {
  id: string;
  target_type: ReportType;
  reporter: Who;
  reason: ReportReason;
  note: string;
  name: string;
  about: string;
  avatar: string | null;
  messages: CaseMessage[];
  created_at: string;
  resolved_at: string | null;
}

export type DecisionAction =
  | "dismiss"
  | "warn"
  | "suspend"
  | "close"
  | "restore"
  | "delete_group";

export interface CaseDecision {
  action: DecisionAction;
  reason: ReportReason | null;
  note: string;
  until: string | null;
  staff: string;
  created_at: string;
}

export interface ReportCaseDetail {
  target_type: CaseType;
  target_id: string;
  name: string;
  avatar: string | null;
  /** Only for a person. */
  account?: {
    status: "active" | "suspended" | "closed";
    suspended_until: string | null;
    is_staff: boolean;
  };
  /** Only for a group. */
  group?: { exists: boolean; owner: Who };
  reports: CaseReport[];
  actions: CaseDecision[];
}

export const SUSPENSION_DAYS = [1, 7, 30] as const;

export interface Decision {
  action: DecisionAction;
  /** The person is told. */
  reason?: ReportReason;
  days?: (typeof SUSPENSION_DAYS)[number];
  /** Only for the staff. */
  note: string;
  /** What was on the screen. Reports that came in since then stay open. */
  report_ids: string[];
}

export const getCases = async (
  status: CaseStatus,
  page: number,
): Promise<ReportCase[]> =>
  (
    await apiClient.get<ApiResponse<ReportCase[]>>(
      `/reports?status=${status}&page=${page}`,
    )
  ).data ?? [];

export const getCase = async (
  type: CaseType,
  id: string,
): Promise<ReportCaseDetail> =>
  (await apiClient.get<ApiResponse<ReportCaseDetail>>(`/reports/${type}/${id}`))
    .data as ReportCaseDetail;

export const decide = (type: CaseType, id: string, decision: Decision) =>
  apiClient.post(`/reports/${type}/${id}/actions`, decision);
