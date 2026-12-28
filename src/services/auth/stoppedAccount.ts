import dayjs from "dayjs";
import { ApiError } from "@/lib/apiClient";
import { reasonInText } from "@/services/reports/reportService";

interface StoppedAccount {
  error?: string;
  data?: { until?: string | null; reason?: string | null };
}

/**
 * Why the staff keeps someone from signing in, in the time of this device. Null when
 * the login failed for another reason.
 */
export function stoppedAccountText(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.status !== 403) return null;

  const { error: code, data } = (error.body ?? {}) as StoppedAccount;
  const reason = reasonInText(data?.reason);
  const why = reason ? ` Reason: ${reason}.` : "";

  if (code === "account_closed") return `Your account is closed.${why}`;
  if (code !== "account_suspended") return null;

  const until = data?.until
    ? ` until ${dayjs(data.until).format("D MMMM YYYY, hh:mm A")}`
    : "";
  return `Your account is suspended${until}.${why}`;
}
