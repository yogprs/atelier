import { ref } from "vue";
import type { ReportType } from "@/services/reports/reportService";

export interface ReportTarget {
  type: ReportType;
  id: string;
  /** Of the person or the group. For a message, of who wrote it. */
  name: string;
  /** The person, to block them as well. Not for a group. */
  userId?: string;
  /** Asked from the server when it is not known here. */
  isBlocked?: boolean;
  /** The group where the profile of a person was opened. */
  roomId?: string;
  /** The owner of a group has to hand it over before leaving. */
  isOwner?: boolean;
}

/** What DialogReport asks about. It is there once, for every page of the app. */
const target = ref<ReportTarget | null>(null);

export const useReport = () => ({
  target,
  report: (about: ReportTarget) => {
    target.value = about;
  },
});
