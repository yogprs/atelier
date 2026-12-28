import apiClient from "@/lib/apiClient";
import type { ApiResponse } from "@/types/general";

/** A warning from the staff that was not read yet. */
export interface AccountNotice {
  id: string;
  /** One of the reasons of a report. */
  reason: string;
  created_at: string;
}

export const getNotices = async (): Promise<AccountNotice[]> =>
  (await apiClient.get<ApiResponse<AccountNotice[]>>("/users/notices")).data ??
  [];

export const readNotice = (id: string) => apiClient.put(`/users/notices/${id}`);
