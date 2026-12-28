<script setup lang="ts">
import GroupDetail from "@/components/app/chat/GroupDetail.vue";
import UserDetail from "@/components/app/chat/UserDetail.vue";
import ContactBar from "@/components/app/chat/ContactBar.vue";
import ChatHeader from "@/components/app/ChatHeader.vue";
import ChatMessage from "@/components/app/ChatMessage.vue";
import DialogNewChat from "@/components/app/DialogNewChat.vue";
import { useChatPage } from "@/composables/useChatPage";
import { usePersonActions } from "@/composables/usePersonActions";
import { useReport } from "@/composables/useReport";
import apiClient from "@/lib/apiClient";
import { getPerson } from "@/services/contacts/contactService";
import { useAuthStore } from "@/stores/auth";
import { useOutboxStore } from "@/stores/outbox";
import { applyRelation, useRelationUpdates } from "@/stores/relation";
import { useRoomStore } from "@/stores/room";
import { useWebSocketStore } from "@/stores/websocket";
import type { ApiResponse } from "@/types/general";
import type {
  ApiRoom,
  LastMessage,
  RoomMember,
  RoomType,
} from "@/types/room";
import type { Person } from "@/types/user";
import { formatListDate } from "@/utils/dateFormat";
import { Icon } from "@iconify/vue";
import { Button, useToast } from "primevue";
import AvatarImage from "@/components/app/AvatarImage.vue";
import { nextTick, onMounted, ref, watch } from "vue";

const websocket = useWebSocketStore();
const auth = useAuthStore();
const roomStore = useRoomStore();
const outbox = useOutboxStore();
const toast = useToast();

useChatPage();

const scrollChat = ref<any>(null);

const rooms = ref<ApiRoom[]>([]);
const loading = ref<boolean>();

// const selectedRoom = ref<Pick<
//   ApiRoom,
//   "id" | "target_user_id" | "room_type"
// > | null>();
// const selectedRoomId = ref<string | null>();
// const selectedTargetUserId = ref<string | null>();
// const roomDetail = ref<RoomDetail | null>();
const userDetail = ref<Person | null>(null);
const { busy, add, remove, block, unblock } = usePersonActions(userDetail);
const { report } = useReport();

const reportUser = () => {
  const person = userDetail.value;
  if (!person) return;
  report({
    type: "user",
    id: person.id,
    name: person.username,
    userId: person.id,
    isBlocked: person.is_blocked,
  });
};

useRelationUpdates((update) => {
  const member = roomStore.roomDetail?.members?.find(
    ({ user_id }) => user_id === update.user_id,
  );
  // Being a contact is not shown there.
  if (member) applyRelation(member, { ...update, is_contact: undefined });
});
const showDialog = ref(false);
const showDetail = ref(false);

const lastProcessedTriggerRef = ref<number>(-1);

onMounted(() => {
  getRooms();
  // The connection may have come back while another page was open.
  outbox.retryAll();
});

const getLastMessageUser = (id: string, username: string) => {
  if (!username && !id) return "";
  const isSession = auth.session?.user?.user_id === id;
  return `${isSession ? "You" : username}:`;
};

/** Same texts as the server, because live messages come without them. */
const getLastMessageText = (message?: LastMessage | null) => {
  if (message?.message_type === "image") return "Sent Photo";
  if (message?.content) return message.content;
  if (message?.message_type === "file") return "Sent File";
  if (message?.message_type === "mixed") return "Sent Files";
  return "";
};

// const handleKeyDown = (event: KeyboardEvent): void => {
//   if (event.key === "Escape") {
//     if (selectedRoom.value) {
//       selectedRoom.value = null;
//       selectedRoomId.value = null;
//       selectedTargetUserId.value = null;
//     }
//   }
// };

const toggleShowDialog = () => {
  showDialog.value = true;
};

const activeRoom = (room: ApiRoom): boolean => {
  if (roomStore.selectedRoom?.id) {
    return roomStore.selectedRoom?.id === room?.id;
  } else if (roomStore.selectedRoom?.targetUserId) {
    return roomStore.selectedRoom?.targetUserId === room?.target_user_id;
  }
  return false;
};

const scrollToTop = async () => {
  await nextTick();

  // Another page can be open by now.
  if (scrollChat.value) scrollChat.value.scrollTop = 0;
};

const selectRoom = (idRoom: string, idUser: string, roomType: RoomType) => {
  roomStore.setSelectedRoom({
    id: idRoom,
    targetUserId: idUser ?? null,
    roomType: roomType,
  });
  // selectedRoom.value = {
  //   id: idRoom,
  //   target_user_id: idUser ?? null,
  //   room_type: roomType,
  // };
};

const getRooms = async () => {
  loading.value = true;
  try {
    const response = await apiClient.get<ApiResponse<ApiRoom[]>>("/room/");
    rooms.value = response.data ?? [];

    // A chat opened as new has a room once either side has written.
    const selected = roomStore.selectedRoom;
    if (selected?.targetUserId && !selected.id) {
      const room = rooms.value.find(
        (r) => r.target_user_id === selected.targetUserId,
      );
      if (room) roomStore.setSelectedRoom({ ...selected, id: room.id });
    }
  } catch (e) {
    console.error(e);
  } finally {
    loading.value = false;
  }
};

/** The user is no longer in a group, or it was deleted. */
const closeGroup = (id: string) => {
  if (roomStore.selectedRoom?.id !== id) return;
  const name = rooms.value.find((room) => room.id === id)?.name;
  roomStore.setSelectedRoom(null);
  toast.add({
    severity: "info",
    summary: `You are no longer in ${name || "this group"}.`,
    life: 5000,
  });
};

/** Load the open group again after someone changed it. */
const refreshGroup = async () => {
  const room = roomStore.selectedRoom;
  if (room?.roomType !== "group" || !room.id) return;
  if (!(await roomStore.getRoomDetail(room.id))) closeGroup(room.id);
};

// const getRoomDetail = async () => {
//   if (!selectedRoom.value?.id) return;
//   try {
//     const response = await apiClient.get<ApiResponse<RoomDetail>>(
//       `/room/${selectedRoom.value?.id}`,
//     );

//     roomDetail.value = response.data;
//   } catch (error) {
//     console.error(error);
//   }
// };

const getUser = async () => {
  // if (!selectedRoom.value?.target_user_id) return;
  const targetUserId = roomStore.selectedRoom?.targetUserId;
  if (!targetUserId) return;
  try {
    const person = await getPerson(targetUserId);

    // Another chat was opened while this was loading.
    if (roomStore.selectedRoom?.targetUserId !== targetUserId) return;
    userDetail.value = person;
  } catch (error) {
    console.error(error);
  }
};

watch(
  () => roomStore.conversationKey,
  () => {
    showDetail.value = false;
    // Never show the previous chat's name above the new one.
    userDetail.value = null;
    roomStore.roomDetail = null;
    if (roomStore.selectedRoom?.roomType === "group") {
      refreshGroup();
    } else {
      getUser();
    }
  },
  {
    immediate: true,
  },
);

// watch(
//   () => selectedRoom.value,
//   () => {
//     if (selectedRoom.value?.id === selectedRoomId.value) return;
//     selectedRoomId.value = selectedRoom.value?.id;
//     selectedTargetUserId.value = selectedRoom.value?.target_user_id;
//     showDetail.value = false;
//     if (selectedRoom.value?.room_type === "group") {
//       userDetail.value = null;
//       roomStore.getRoomDetail(selectedRoom.value?.id);
//     } else {
//       roomStore.roomDetail = null;
//       getUser();
//     }
//   },
//   {
//     immediate: true,
//   },
// );

watch(
  () => websocket.triggerUpdate,
  () => {
    if (websocket.triggerUpdate === lastProcessedTriggerRef.value) return;

    lastProcessedTriggerRef.value = websocket.triggerUpdate;

    const msg = websocket.lastMessage;

    if (!msg || !msg.room_id) return;

    if (msg.type === "room_removed") closeGroup(msg.room_id);
    if (
      msg.type === "room_updated" &&
      msg.room_id === roomStore.selectedRoom?.id
    ) {
      refreshGroup();
    }

    const isChatMessage = [
      "text",
      "image",
      "file",
      "mixed",
      "message",
      "message_group",
    ].includes(msg.type);

    if (!isChatMessage) return;

    rooms.value = rooms.value.map((room) => {
      if (room.id !== msg.room_id) return room;

      return {
        ...room,
        last_message: {
          id: msg.message_id ?? `temp-${Date.now()}`,
          content: msg.body ?? "",
          user_id: msg.sender_id ?? "",
          user_name: msg.sender_name ?? "",
          message_type: msg.type ?? "text",
          timestamp: new Date(msg.timestamp ?? Date.now()).toISOString(),
        },
      };
    });

    const index = rooms.value.findIndex(
      (room) => room.id === msg.room_id,
    );

    if (index > 0) {
      const [room] = rooms.value.splice(index, 1);
      rooms.value.unshift(room);
    }
  },
  {
    immediate: true,
  },
);

watch(
  () => websocket.lastMessage,
  async () => {
    if (!websocket.lastMessage) return;
    const { type } = websocket.lastMessage;
    await getRooms();
    // Only a message or a new chat moves to the top of the list.
    if (type !== "room_updated" && type !== "room_removed") scrollToTop();
    websocket.setLastMessage(null);
  },
  {
    immediate: true,
  },
);

watch(
  () => websocket.reconnectCount,
  () => {
    getRooms();
    refreshGroup();
    getUser();
    outbox.retryAll();
  },
);

watch(
  () => roomStore.isUpdated,
  () => {
    if (!roomStore.isUpdated) return;

    getRooms();

    if (roomStore.updatedType === "update") {
      roomStore.getRoomDetail(roomStore.selectedRoom?.id as string);
    } else if (roomStore.updatedType === "leave") {
      roomStore.setSelectedRoom(null);
      showDetail.value = false;
    } else if (roomStore.updatedType === "create") {
      roomStore.setSelectedMembers([]);
    }

    roomStore.setUpdated(false, null);
  },
  {
    immediate: true,
  },
);

// onMounted(() => {
//   window.addEventListener("keydown", handleKeyDown);
// });

// onUnmounted(() => {
//   window.removeEventListener("keydown", handleKeyDown);
// });
</script>

<template>
  <main class="w-full h-full">
    <div class="w-full h-full flex flex-row">
      <div
        class="w-full md:w-80 lg:w-100 h-full shrink-0 rounded-tl-xl overflow-hidden flex flex-col pb-px"
        :class="{ 'max-md:hidden': roomStore.selectedRoom }"
      >
        <div class="flex justify-between p-4">
          <h1 class="font-semibold text-2xl">Chats</h1>
          <div class="flex gap-4">
            <Button
              @click="toggleShowDialog"
              v-tooltip.bottom="{
                value: 'New Chat',
                pt: {
                  arrow: {
                    style: {
                      borderBottomColor: 'var(--p-primary-color)',
                    },
                  },
                  text: 'bg-primary! text-primary-contrast! text-sm! font-regular!',
                },
              }"
              unstyled
              class="flex gap-4 p-2 rounded-full cursor-pointer hover:scale-110 transition-all duration-500 hover:bg-[#F0F2FF]"
            >
              <template #icon>
                <Icon icon="bx:message-add" class="size-6 text-primary-base" />
              </template>
            </Button>
            <Button
              v-tooltip.bottom="{
                value: 'Menu',
                pt: {
                  arrow: {
                    style: {
                      borderBottomColor: 'var(--p-primary-color)',
                    },
                  },
                  text: 'bg-primary! text-primary-contrast! text-sm! font-regular!',
                },
              }"
              unstyled
              class="flex gap-4 p-2 rounded-full cursor-pointer hover:scale-110 transition-all duration-500 hover:bg-[#F0F2FF]"
            >
              <template #icon>
                <Icon
                  icon="material-symbols:more-vert"
                  class="size-6 text-primary-base"
                />
              </template>
            </Button>
          </div>
        </div>
        <div ref="scrollChat" class="w-full h-full overflow-y-auto scroll-chat">
          <div class="flex flex-col gap-2 px-4">
            <div :key="room.id" v-for="room in rooms" class="w-full">
              <div
                @click="
                  selectRoom(room.id, room?.target_user_id, room.room_type)
                "
                :class="`flex flex-row gap-2 p-2 rounded-xl group items-center hover:bg-neutral-border/40 ${activeRoom(room) ? 'bg-neutral-border/40' : 'bg-transparent'} transition-all duration-500 cursor-pointer`"
              >
                <div class="relative size-12">
                  <div
                    class="size-12 overflow-hidden rounded-full border-2 border-slate-200"
                  >
                    <AvatarImage
                      :src="room.avatar ?? room.target_avatar_url"
                      :alt="`avatar-${room.name || room.target_username}`"
                      :kind="room.room_type === 'group' ? 'group' : 'user'"
                    />
                  </div>
                  <!-- Status Online Indicator -->
                  <!-- <span
                    class="absolute bottom-0 right-0 block h-3 w-3 rounded-full bg-green-500 ring-2 ring-white"
                  ></span> -->
                </div>

                <div class="w-full flex justify-between gap-2 overflow-hidden">
                  <div class="flex flex-col gap-1 flex-1 min-w-0">
                    <span
                      class="text-sm font-medium text-primary-base truncate"
                      >{{
                        room?.name?.length > 0
                          ? room?.name
                          : room?.target_username
                      }}</span
                    >
                    <p class="text-xs font-normal text-slate-800 truncate">
                      <span v-if="room?.last_message" class="font-medium">
                        {{
                          getLastMessageUser(
                            room.last_message.user_id,
                            room.last_message.user_name,
                          )
                        }}
                      </span>
                      {{ getLastMessageText(room?.last_message) }}
                    </p>
                  </div>
                  <div
                    v-if="room?.last_message"
                    class="flex shrink-0 flex-col gap-1"
                  >
                    <span class="text-xs font-normal text-slate-800">{{
                      formatListDate(room.last_message.timestamp)
                    }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div
        class="flex-1 h-full min-w-0 flex relative overflow-hidden"
        :class="{ 'max-md:hidden': !roomStore.selectedRoom }"
      >
        <div
          class="flex flex-col w-full h-full min-w-0 bg-neutral-white shadow-xl relative flex-1"
        >
          <div
            v-if="roomStore.selectedRoom"
            class="w-full h-full flex flex-col min-h-0"
          >
            <ChatHeader
              @open-detail="showDetail = !showDetail"
              @back="roomStore.setSelectedRoom(null)"
              :data="{
                id:
                  (roomStore.roomDetail?.id as string) ??
                  (userDetail?.id as string),
                name: roomStore.roomDetail?.name as string,
                username: userDetail?.username as string,
                room_type: roomStore.roomDetail?.room_type as RoomType,
                avatar:
                  (roomStore.roomDetail?.avatar as string) ??
                  userDetail?.avatar,
                member_count: roomStore.roomDetail?.member_count as number,
                members: roomStore.roomDetail?.members as RoomMember[],
              }"
            />

            <ContactBar
              v-if="
                userDetail?.is_contact === false &&
                userDetail.is_blocked === false
              "
              :username="userDetail.username"
              :busy="busy"
              @add="add"
              @block="block"
              @report="reportUser"
            />

            <ChatMessage
              class="flex-1 min-h-0"
              :key="roomStore.conversationKey as string"
              :conversation="roomStore.conversationKey as string"
              :id-user="roomStore.selectedRoom?.targetUserId"
              :id-room="roomStore.selectedRoom?.id"
            >
              <template v-if="userDetail?.is_blocked" #composer>
                <div
                  class="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-neutral-border px-4 py-3"
                >
                  <p class="text-sm text-neutral-600">
                    You blocked {{ userDetail.username }}.
                  </p>
                  <Button
                    size="small"
                    label="Unblock"
                    :disabled="busy"
                    @click="unblock"
                  />
                </div>
              </template>
            </ChatMessage>
          </div>
        </div>

        <!-- Right Sidebar (Detail) Overlay -->
        <Transition name="slide-right">
          <div
            v-if="showDetail && roomStore.selectedRoom"
            class="absolute right-0 top-0 h-full w-full max-w-md z-50 bg-white shadow-[-10px_0_30px_-15px_rgba(0,0,0,0.1)]"
          >
            <UserDetail
              v-if="roomStore.selectedRoom?.roomType === 'direct' && userDetail"
              :person="userDetail"
              :busy="busy"
              @add="add"
              @remove="remove"
              @block="block"
              @unblock="unblock"
              @close="showDetail = false"
            />
            <GroupDetail
              v-if="
                roomStore.selectedRoom?.roomType === 'group' &&
                roomStore.roomDetail
              "
              :group="{
                id: roomStore.roomDetail.id,
              }"
              @close="showDetail = false"
            />
          </div>
        </Transition>
      </div>
    </div>

    <DialogNewChat v-model:visible="showDialog" />
  </main>
</template>

<style scoped>
.scroll-chat::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

.scroll-chat::-webkit-scrollbar-track {
  background: #f1f1f1;
  border-radius: 4px;
}

.scroll-chat::-webkit-scrollbar-thumb {
  background: #888;
  border-radius: 4px;
}

.scroll-chat::-webkit-scrollbar-thumb:hover {
  background: #555;
}

.slide-right-enter-active,
.slide-right-leave-active {
  transition: transform 0.3s ease;
}

.slide-right-enter-from,
.slide-right-leave-to {
  transform: translateX(100%);
}
</style>
