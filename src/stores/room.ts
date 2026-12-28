import apiClient, { ApiError } from "@/lib/apiClient";
import type { ApiResponse } from "@/types/general";
import type { RoomDetail, RoomType } from "@/types/room";
import type { Person } from "@/types/user";
import { defineStore } from "pinia";

/** Kept whole, because someone found by a search is in no list to look up again. */
export type SelectedMember = Pick<Person, "id" | "avatar" | "username">;

interface RoomState {
  isUpdated: boolean;
  updatedType: "create" | "update" | "leave" | "message" | null;
  roomDetail: RoomDetail | null;
  selectedRoom: {
    id: string | null;
    targetUserId: string | null;
    roomType: RoomType;
  } | null;
  /** Chosen for a new group. */
  selectedMembers: SelectedMember[];
}

export const useRoomStore = defineStore("room", {
  state: (): RoomState => ({
    isUpdated: false,
    updatedType: null,
    roomDetail: null,
    selectedRoom: null,
    selectedMembers: [],
  }),

  getters: {
    /**
     * Identifies the open chat. A direct chat is identified by the other user,
     * so its key stays the same when the first message creates the room.
     */
    conversationKey: ({ selectedRoom }): string | null => {
      if (!selectedRoom) return null;
      return selectedRoom.roomType === "direct" && selectedRoom.targetUserId
        ? `user:${selectedRoom.targetUserId}`
        : `room:${selectedRoom.id}`;
    },
  },

  actions: {
    /** False when the user is no longer in the room, or it was deleted. */
    async getRoomDetail(id: string): Promise<boolean> {
      try {
        const response = await apiClient.get<ApiResponse<RoomDetail>>(
          `/room/${id}`,
        );

        // Another chat was opened while this was loading.
        if (this.selectedRoom?.id === id) {
          this.roomDetail = response.data ?? null;
        }
        return true;
      } catch (error) {
        console.error(error);
        return !(error instanceof ApiError && [403, 404].includes(error.status));
      }
    },

    async leaveGroup(id: string): Promise<void> {
      await apiClient.del(`/members/${id}/leave`);
      // The server may have closed the chat already, and another one can be open.
      if (this.selectedRoom?.id === id) this.setUpdated(true, "leave");
    },

    setSelectedRoom(
      selectedRoom: {
        id: string | null;
        targetUserId: string | null;
        roomType: RoomType;
      } | null,
    ) {
      this.selectedRoom = selectedRoom;
    },

    /** Open the chat with someone. There may be no room yet, so it is looked up. */
    openDirectChat(userId: string) {
      this.selectedRoom = { id: null, targetUserId: userId, roomType: "direct" };
    },

    setSelectedMembers(members: SelectedMember[]) {
      this.selectedMembers = members;
    },

    setUpdated(isUpdate: boolean, type: RoomState["updatedType"]) {
      this.isUpdated = isUpdate;
      this.updatedType = type;
    },
  },
});
