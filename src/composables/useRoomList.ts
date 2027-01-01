import { ref, watch } from "vue";
import apiClient from "@/lib/apiClient";
import { useOutboxStore } from "@/stores/outbox";
import { useRoomStore } from "@/stores/room";
import type { ApiResponse } from "@/types/general";
import type { ApiRoom, LastMessage } from "@/types/room";
import type { MessageAck, MessageEdit } from "@/types/websocket";

const timeOf = (message?: LastMessage | null): number =>
  Date.parse(message?.timestamp ?? "") || 0;

/**
 * The list of chats, newest first. Events change it here, and it is only loaded again when
 * they do not say enough. `onTop` is called when a chat moved to the top.
 */
export function useRoomList(onTop: () => void) {
  const outbox = useOutboxStore();
  const roomStore = useRoomStore();

  const rooms = ref<ApiRoom[]>([]);
  let loading: Promise<void> | null = null;
  let isStale = false;

  /** A chat opened as new has a room once either side has written. */
  const adoptRoom = () => {
    const selected = roomStore.selectedRoom;
    if (!selected?.targetUserId || selected.id) return;
    const room = rooms.value.find(
      (r) => r.target_user_id === selected.targetUserId,
    );
    if (room) roomStore.setSelectedRoom({ ...selected, id: room.id });
  };

  const load = async (): Promise<void> => {
    while (isStale) {
      isStale = false;
      try {
        const response = await apiClient.get<ApiResponse<ApiRoom[]>>("/room/");
        rooms.value = response.data ?? [];
        adoptRoom();
      } catch (error) {
        console.error(error);
      }
    }
    loading = null;
  };

  /** One request at a time, repeated when something happened while it was on its way. */
  const loadRooms = (): Promise<void> => {
    isStale = true;
    loading ??= load();
    return loading;
  };

  const change = (changed: ApiRoom[]) => {
    rooms.value = changed;
    // The answer that is on its way may be from before this.
    if (loading) isStale = true;
  };

  const showMessage = async (id: string, message: LastMessage) => {
    const room = rooms.value.find((r) => r.id === id);
    if (!room) {
      await loadRooms();
    } else {
      // The answer to a sent message can come after the reply to it.
      if (timeOf(room.last_message) > timeOf(message)) return;
      change([
        { ...room, last_message: message },
        ...rooms.value.filter((r) => r.id !== id),
      ]);
    }
    onTop();
  };

  const addRoom = (room: ApiRoom) => {
    if (rooms.value.some((r) => r.id === room.id)) return;
    change([room, ...rooms.value]);
    adoptRoom();
    onTop();
  };

  const removeRoom = (id: string) =>
    change(rooms.value.filter((room) => room.id !== id));

  /** The text of a message was changed, or the message was deleted. */
  const editMessage = ({ id, content, message_type, deleted }: MessageEdit) =>
    change(
      rooms.value.map((room) => {
        const last = room.last_message;
        // Nothing changes a deleted message, so an edit that comes later is older.
        if (last?.id !== id || last.deleted) return room;
        return {
          ...room,
          last_message: { ...last, content, message_type, deleted },
        };
      }),
    );

  /** Something this user wrote was stored. The ack does not have the text. */
  const acknowledge = async (ack: MessageAck) => {
    if (outbox.sentIds.has(ack.client_message_id ?? "")) return;
    const room = rooms.value.find((r) => r.id === ack.room_id);
    // From another device it arrives as a message too, before the ack.
    if (timeOf(room?.last_message) >= Date.parse(ack.timestamp)) return;
    await loadRooms();
    onTop();
  };

  watch(
    () => outbox.lastSent,
    (message) => {
      if (!message) return;
      void showMessage(message.room_id, {
        id: message.id,
        content: message.content,
        user_id: message.sender_id,
        user_name: message.sender_name,
        message_type: message.message_type,
        timestamp: message.timestamp,
        // On another device, before the answer to a second try came.
        deleted: message.deleted,
      });
    },
    // Two messages right after each other are both needed.
    { flush: "sync" },
  );

  return {
    rooms,
    loadRooms,
    showMessage,
    addRoom,
    removeRoom,
    editMessage,
    acknowledge,
  };
}
