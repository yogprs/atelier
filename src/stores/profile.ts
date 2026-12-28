import { defineStore } from "pinia";
import apiClient from "@/lib/apiClient";
import type { ApiResponse } from "@/types/general";
import type { OwnProfile } from "@/types/user";
import { useAuthStore } from "./auth";

/** The profile of the signed-in user, as the server has it. */
export const useProfileStore = defineStore("profile", {
  state: () => ({ profile: null as OwnProfile | null }),

  getters: {
    isStaff: (state) => state.profile?.is_staff ?? false,
  },

  actions: {
    async load(): Promise<void> {
      const { data } =
        await apiClient.get<ApiResponse<OwnProfile>>("/users/me");
      // Someone else can have signed in while this was loading.
      if (data && data.id === useAuthStore().user?.user_id) this.profile = data;
    },
  },
});
