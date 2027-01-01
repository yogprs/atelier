import { computed, onUnmounted } from "vue";
import { useConfirm, useToast } from "primevue";
import {
  DELETE_WINDOW,
  deleteMessage,
  EDIT_WINDOW,
  messageErrorText,
} from "@/services/messages/messageService";
import { useAuthStore } from "@/stores/auth";
import { useRoomStore } from "@/stores/room";
import type { Message } from "@/types/chatMessage";
import type { MessageEdit } from "@/types/websocket";

/** What the user may do with the messages of the open chat. */
export function useMessageActions(onChange: (edit: MessageEdit) => void) {
  const auth = useAuthStore();
  const roomStore = useRoomStore();
  const confirm = useConfirm();
  const toast = useToast();

  const isGroupAdmin = computed(() => {
    const room = roomStore.roomDetail;
    return (
      room?.room_type === "group" &&
      !!room.members?.some(
        ({ user_id, role }) =>
          user_id === auth.user?.user_id && role === "admin",
      )
    );
  });

  const isOwn = (message: Message) => message.sender_id === auth.user?.user_id;

  /** Written by a person, and on the server. One that is still being sent is not. */
  const isStored = (message: Message) =>
    message.message_type !== "system" && !message.deleted && !message.status;

  const isWithin = (message: Message, time: number) =>
    Date.now() - Date.parse(message.timestamp) < time;

  const canEdit = (message: Message) =>
    isStored(message) && isOwn(message) && isWithin(message, EDIT_WINDOW);

  const canDelete = (message: Message) =>
    isStored(message) &&
    (isOwn(message) || isGroupAdmin.value) &&
    isWithin(message, DELETE_WINDOW);

  /** What someone else wrote. The sender is unknown once their account is gone. */
  const canReport = (message: Message) =>
    isStored(message) && !!message.sender_id && !isOwn(message);

  const remove = async (message: Message): Promise<void> => {
    try {
      onChange(await deleteMessage(message.id));
    } catch (error) {
      console.error(error);
      // It worked, only the answer got lost.
      if (message.deleted) return;
      toast.add({
        severity: "error",
        summary: "Could not delete the message.",
        detail: messageErrorText(error, "delete"),
        life: 5000,
      });
    }
  };

  const askToDelete = (message: Message) => {
    confirm.require({
      header: isOwn(message)
        ? "Delete this message?"
        : `Delete this message from ${message.sender_name}?`,
      message: "It is deleted for everyone in this chat. This cannot be undone.",
      accept: () => remove(message),
      defaultFocus: "reject",
      rejectProps: {
        label: "Cancel",
        severity: "secondary",
        text: true,
        class: "text-neutral-600!",
      },
      acceptProps: { label: "Delete", severity: "danger" },
    });
  };

  // The question is shown outside of the component that asks it.
  onUnmounted(() => confirm.close());

  return { isOwn, canEdit, canDelete, canReport, askToDelete };
}
