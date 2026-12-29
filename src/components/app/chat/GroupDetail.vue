<script setup lang="ts">
import apiClient, { getErrorReason } from "@/lib/apiClient";
import { getPerson } from "@/services/contacts/contactService";
import { useAuthStore } from "@/stores/auth";
import { useRoomStore } from "@/stores/room";
import type { RoomMember } from "@/types/room";
import type { Person } from "@/types/user";
import { Icon } from "@iconify/vue";
import AvatarImage from "../AvatarImage.vue";
import dayjs from "dayjs";
import { Button, InputText, useConfirm, useToast } from "primevue";
import { computed, onUnmounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import ImageCropper from "@/components/app/ImageCropper.vue";
import DialogSearchMember from "../DialogSearchMember.vue";
import { useEscape } from "@/composables/useEscape";
import { useReport } from "@/composables/useReport";
import { getPictureProblem, PICTURE_TYPES } from "@/utils/pictureCheck";

interface MenuItem {
  label: string;
  icon: string;
  action: () => void;
}

const MENU_WIDTH = 240;
const MENU_HEIGHT = 180;

const props = defineProps<{
  group: {
    id: string;
  };
}>();

const emit = defineEmits(["close"]);

const toast = useToast();
const confirm = useConfirm();

const auth = useAuthStore();
const roomStore = useRoomStore();

const router = useRouter();

// const groupDetail = ref<RoomDetail>();
const creatorGroup = ref<Person | null>(null);
const showEditName = ref<boolean>(false);
const nameModel = ref<string>();
const descriptionModel = ref<string>();
const showEditDescription = ref<boolean>(false);
const fileInput = ref<HTMLInputElement | null>(null);

const selectedFile = ref<File | null>(null);

const showCropper = ref<boolean>(false);
const cropImage = ref<string>("");
const showSearchMember = ref<boolean>(false);
const visibleMenu = ref<boolean>(false);

const menuPosition = ref({
  x: 0,
  y: 0,
});

const items = ref<MenuItem[]>([]);

useEscape(visibleMenu, () => {
  visibleMenu.value = false;
});

const groupMembers = computed(() => {
  const userId = auth.session?.user?.user_id;
  const members = roomStore.roomDetail?.members
    ? [...roomStore.roomDetail.members].sort((a, b) => {
        // 1. User login first
        if (a.user_id === userId && b.user_id !== userId) return -1;
        if (a.user_id !== userId && b.user_id === userId) return 1;

        // 2. Admin
        if (a.role === "admin" && b.role !== "admin") return -1;
        if (a.role !== "admin" && b.role === "admin") return 1;

        // 3. Members
        return 0;
      })
    : [];

  return members.slice(0, 10);
});

const groupAdmin = computed(() => {
  return roomStore.roomDetail?.members?.filter(
    (member) => member.role === "admin",
  );
});

const isSessionAdmin = computed(() => {
  return (
    groupAdmin.value?.find(
      (member) => member.user_id === auth.session?.user?.user_id,
    )?.role === "admin"
  );
});

const getUsername = (user: { id: string; username: string }) => {
  return user?.id === auth.session?.user?.user_id ? "you" : user?.username;
};

/**
 * What the signed-in user may do to a member. The server lets only the owner
 * change an admin, hands ownership only to an admin and never removes one.
 */
const getMemberActions = (member: RoomMember): MenuItem[] => {
  const userId = auth.session?.user?.user_id;
  const ownerId = roomStore.roomDetail?.created_by;

  if (
    !isSessionAdmin.value ||
    member.user_id === userId ||
    member.user_id === ownerId
  ) {
    return [];
  }

  if (member.role !== "admin") {
    return [
      {
        label: "Promote to admin",
        icon: "mdi:user-check-outline",
        action: () => promote(member.user_id),
      },
      {
        label: "Remove from group",
        icon: "material-symbols:remove",
        action: () => confirmRemove(member),
      },
    ];
  }

  if (userId !== ownerId) return [];

  return [
    {
      label: "Promote to owner group",
      icon: "material-symbols:crown-outline",
      action: () => confirmTransfer(member),
    },
    {
      label: "Demote to member",
      icon: "mdi:user-remove-outline",
      action: () => demote(member.user_id),
    },
  ];
};

const toggleContextMember = (event: MouseEvent, member: RoomMember) => {
  event.preventDefault();
  event.stopPropagation();

  items.value = getMemberActions(member);
  if (!items.value.length) return;

  let x = event.clientX;
  let y = event.clientY;

  if (x + MENU_WIDTH > window.innerWidth) {
    x = window.innerWidth - MENU_WIDTH - 8;
  }

  if (y + MENU_HEIGHT > window.innerHeight) {
    y = window.innerHeight - MENU_HEIGHT - 8;
  }

  menuPosition.value = { x, y };

  visibleMenu.value = true;
};

const openFilePicker = () => {
  fileInput.value?.click();
};

const setShowSearchMember = () => {
  showSearchMember.value = true;
};

const handleFileChange = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  // Or choosing the same file again would do nothing.
  input.value = "";
  if (!file) return;

  const problem = await getPictureProblem(file);
  if (problem) {
    toast.add({ severity: "warn", summary: problem, life: 5000 });
    return;
  }

  URL.revokeObjectURL(cropImage.value);
  selectedFile.value = file;
  cropImage.value = URL.createObjectURL(file);
  showCropper.value = true;
};

const setShowInput = (type: "desc" | "name") => {
  if (type === "name") {
    nameModel.value = roomStore.roomDetail?.name;
    showEditName.value = true;
    return;
  }
  descriptionModel.value = roomStore.roomDetail?.description;
  showEditDescription.value = true;
};

const openProfile = (id: string) => {
  if (id === auth.user?.user_id) return;
  // A report from there is about what was written in this group.
  router.push({
    name: "personView",
    params: { id },
    query: { room: props.group.id },
  });
};

const setSaveInput = async (type: "desc" | "name") => {
  if (type === "name") {
    const name = nameModel.value?.trim() ?? "";
    if (name !== roomStore.roomDetail?.name && name.length < 3) {
      toast.add({
        severity: "warn",
        summary: "The group name needs at least 3 characters.",
        life: 5000,
      });
      return;
    }
    showEditName.value = false;
    if (name === roomStore.roomDetail?.name) return;
    updateGroup({ name });
    return;
  }
  showEditDescription.value = false;
  if (descriptionModel.value === roomStore.roomDetail?.description) return;
  await updateGroup({
    description: descriptionModel.value,
  });
};

// const getRoomDetail = async () => {
//   if (!props.group?.id) return;
//   try {
//     const response = await apiClient.get<ApiResponse<RoomDetail>>(
//       `/room/${props.group?.id}`,
//     );

//     roomStore.roomDetail = response.data;
//     descriptionModel.value = response.data?.description;
//     nameModel.value = response.data?.name;
//     previewImage.value = response.data?.avatar;
//   } catch (error) {
//     console.error(error);
//   }
// };

const showError = (summary: string, error: unknown) => {
  console.error(error);
  toast.add({
    severity: "error",
    summary,
    detail: getErrorReason(error),
    life: 5000,
  });
};

/** Change the group, then show it as the server has it now. */
const change = async (failure: string, action: () => Promise<unknown>) => {
  const id = props.group.id;
  try {
    await action();
  } catch (error) {
    showError(failure, error);
  }
  // Also after a refusal, because someone else may have changed the group.
  await roomStore.getRoomDetail(id);
};

const promote = (memberId: string) =>
  change("Failed to promote to admin on group.", () =>
    apiClient.patch(`/members/promote/${props.group.id}`, {
      target_user_id: memberId,
    }),
  );

const demote = (memberId: string) =>
  change("Failed to demote to member on group.", () =>
    apiClient.patch(`/members/demote/${props.group.id}`, {
      target_user_id: memberId,
    }),
  );

const getCreator = async () => {
  const id = roomStore.roomDetail?.created_by;
  if (!id) return;
  try {
    creatorGroup.value = await getPerson(id);
  } catch (error) {
    console.error(error);
  }
};

const removeMember = (memberId: string) =>
  change("Failed to remove from group.", () =>
    apiClient.del(`/members/${props.group.id}/remove`, {
      body: { members: [memberId] },
    }),
  );

const transferOwnership = (memberId: string) =>
  change("Failed to promote to owner group.", () =>
    apiClient.patch(`/members/transfer/${props.group.id}`, {
      target_user_id: memberId,
    }),
  );

/** None of these can be undone from here, so Enter must not accept. */
const askFirst = (
  header: string,
  message: string,
  acceptLabel: string,
  accept: () => void,
) => {
  confirm.require({
    header,
    message,
    accept,
    defaultFocus: "reject",
    rejectProps: {
      label: "Cancel",
      severity: "secondary",
      text: true,
      class: "text-neutral-600!",
    },
    acceptProps: { label: acceptLabel, severity: "danger" },
  });
};

const confirmRemove = (member: RoomMember) => {
  askFirst(
    "Remove from group",
    `Remove ${member.username} from this group?`,
    "Remove",
    () => removeMember(member.user_id),
  );
};

const confirmTransfer = (member: RoomMember) => {
  askFirst(
    "Promote to owner group",
    `Make ${member.username} the owner? You will become an ordinary member and cannot undo this.`,
    "Make owner",
    () => transferOwnership(member.user_id),
  );
};

const confirmLeave = () => {
  const who = roomStore.roomDetail?.is_private ? "an admin" : "a member";
  askFirst(
    "Exit group",
    `Leave ${roomStore.roomDetail?.name}? You can only come back when ${who} adds you again.`,
    "Exit",
    leaveGroup,
  );
};

const uploadAvatar = async (file: File) => {
  const formData = new FormData();
  formData.append("avatar", file);

  // The cropper covers the whole screen, the reason of a failure too.
  showCropper.value = false;
  await change("Failed to change the group picture.", () =>
    apiClient.patch(`/room/avatar/${props.group.id}`, formData),
  );
  // The list of chats shows the picture too.
  roomStore.setUpdated(true, "update");
};

const updateGroup = async (body: { name?: string; description?: string }) => {
  await change("Failed to update the group.", () =>
    apiClient.patch(`/room/${props.group.id}`, body),
  );
  roomStore.setUpdated(true, "update");
};

const { report } = useReport();

const reportGroup = () => {
  const group = roomStore.roomDetail;
  if (!group) return;
  report({
    type: "group",
    id: group.id,
    name: group.name,
    isOwner: group.created_by === auth.user?.user_id,
  });
};

const leaveGroup = async () => {
  try {
    await roomStore.leaveGroup(props.group.id);
  } catch (error) {
    showError("Failed to leave group.", error);
  }
};

// onMounted(() => {
//   roomStore.getRoomDetail(roomStore.roomDetail?.id as string);
// });

watch(
  () => props.group?.id,
  () => {
    roomStore.getRoomDetail(roomStore.roomDetail?.id as string);
  },
  {
    immediate: true,
  },
);

watch(
  () => roomStore.roomDetail,
  () => {
    if (!roomStore.roomDetail?.id) return;
    getCreator();
  },
  {
    immediate: true,
  },
);

// Someone else can take the role away while a menu or a field is open.
watch(isSessionAdmin, (isAdmin) => {
  if (isAdmin) return;
  showEditName.value = false;
  showEditDescription.value = false;
  showCropper.value = false;
  visibleMenu.value = false;
  confirm.close();
});

// The question is shown outside of this component.
onUnmounted(() => {
  confirm.close();
  URL.revokeObjectURL(cropImage.value);
});
</script>

<template>
  <div
    class="flex flex-col h-full bg-neutral-bg w-full max-w-md max-lg:max-w-none border-l border-neutral-border/50 overflow-hidden overflow-y-auto relative"
  >
    <!-- Header -->
    <div
      class="flex items-center gap-6 px-6 py-4 sticky top-0 z-20 shadow-sm bg-neutral-white"
    >
      <button
        @click="emit('close')"
        class="touch-target p-2 -ml-2 hover:bg-neutral-border/50 rounded-full cursor-pointer transition-colors flex items-center justify-center"
      >
        <Icon icon="carbon:close" class="text-xl" />
      </button>
      <h2 class="text-base font-medium">Group info</h2>
    </div>

    <!-- Group Info -->
    <div class="flex flex-col items-center py-6 px-4 mb-2 shadow-sm">
      <div
        @click="isSessionAdmin && openFilePicker()"
        class="w-48 h-48 rounded-full overflow-hidden mb-5 bg-neutral-bg shrink-0 relative group"
        :class="{ 'cursor-pointer': isSessionAdmin }"
      >
        <AvatarImage
          :src="roomStore.roomDetail?.avatar"
          alt="Group Avatar"
          kind="group"
        />
        <div
          v-if="isSessionAdmin"
          class="absolute inset-0 bg-black/40 hidden group-hover:flex items-center justify-center transition-all pointer-coarse:top-auto pointer-coarse:flex pointer-coarse:py-2"
        >
          <div class="flex flex-col items-center text-white">
            <Icon icon="carbon:camera" class="text-xl mb-1 pointer-coarse:mb-0" />
            <span class="text-xs uppercase pointer-coarse:hidden">Change</span>
          </div>
        </div>
        <!-- Hidden Input -->
        <input
          ref="fileInput"
          type="file"
          class="hidden"
          :accept="PICTURE_TYPES.join()"
          @change="handleFileChange"
        />
      </div>
      <div class="w-full flex flex-row justify-between">
        <div class="justify-center w-full min-w-0">
          <div v-if="showEditName" class="w-full mb-2">
            <InputText
              v-model="nameModel"
              name="nameGroup"
              maxlength="100"
              class="flex-1 bg-transparent border-0 shadow-none text-black/70! placeholder:text-black/50!"
              size="large"
              fluid
              :pt="{
                root: {
                  class:
                    'bg-neutral-bg! border-t-transparent! border-x-transparent! border-b! border-b-neutral-300! text-black/70! placeholder:text-black/50! ',
                },
              }"
            />
          </div>
          <h1
            v-else
            class="text-2xl font-normal mb-1 text-center wrap-anywhere"
            :class="{ 'ml-10': isSessionAdmin }"
          >
            {{ roomStore.roomDetail?.name }}
          </h1>
        </div>
        <div v-if="isSessionAdmin" class="flex items-center pl-2">
          <Button
            v-if="showEditName"
            @click="setSaveInput('name')"
            v-tooltip.bottom="{
              value: 'Click to save group name',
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
            class="touch-target flex gap-4 p-2 rounded-full cursor-pointer hover:scale-110 transition-all duration-500 hover:bg-[#F0F2FF]"
          >
            <template #icon>
              <Icon icon="material-symbols:check" class="size-5" />
            </template>
          </Button>
          <Button
            v-else
            @click="setShowInput('name')"
            v-tooltip.bottom="{
              value: 'Edit group name',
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
            class="touch-target flex gap-4 p-2 rounded-full cursor-pointer hover:scale-110 transition-all duration-500 hover:bg-[#F0F2FF]"
          >
            <template #icon>
              <Icon icon="material-symbols:edit-outline" class="size-5" />
            </template>
          </Button>
        </div>
      </div>
      <p class="text-sm">
        Group · {{ roomStore.roomDetail?.member_count }} participants
      </p>

      <!-- Action Buttons -->
      <div class="flex items-center justify-center gap-4 mt-6 w-full">
        <button
          class="flex flex-col items-center justify-center gap-1 w-20 py-2 rounded-xl transition-colors bg-black/5 hover:bg-neutral-border/80 cursor-pointer"
        >
          <Icon icon="carbon:phone" class="text-2xl mb-1" />
          <span class="text-sm">Audio</span>
        </button>
        <button
          class="flex flex-col items-center justify-center gap-1 w-20 py-2 rounded-xl transition-colors bg-black/5 hover:bg-neutral-border/80 cursor-pointer"
        >
          <Icon icon="carbon:video" class="text-2xl mb-1" />
          <span class="text-sm">Video</span>
        </button>
        <button
          class="flex flex-col items-center justify-center gap-1 w-20 py-2 rounded-xl transition-colors bg-black/5 hover:bg-neutral-border/80 cursor-pointer"
        >
          <Icon icon="carbon:search" class="text-2xl mb-1" />
          <span class="text-sm">Search</span>
        </button>
      </div>
    </div>

    <!-- Description -->
    <div class="px-6 py-4 mb-2 shadow-sm transition-colors">
      <div class="flex justify-between min-w-0">
        <div v-if="showEditDescription" class="w-full">
          <InputText
            v-model="descriptionModel"
            name="description"
            maxlength="500"
            class="flex-1 bg-transparent border-0 shadow-none text-black/70! placeholder:text-black/50!"
            size="small"
            fluid
            :pt="{
              root: {
                class:
                  'bg-neutral-bg! border-t-transparent! border-x-transparent! border-b! border-b-neutral-300! text-black/70! placeholder:text-black/50! ',
              },
            }"
          />
        </div>
        <p
          v-else
          class="min-w-0 text-sm mb-1 cursor-default whitespace-pre-line wrap-anywhere"
        >
          {{
            roomStore.roomDetail?.description ||
            (isSessionAdmin ? "Add group description" : "No group description")
          }}
        </p>

        <div v-if="isSessionAdmin" class="flex items-center pl-2">
          <Button
            v-if="showEditDescription"
            @click="setSaveInput('desc')"
            v-tooltip.bottom="{
              value: 'Click to save group description',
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
            class="touch-target flex gap-4 p-2 rounded-full cursor-pointer hover:scale-110 transition-all duration-500 hover:bg-[#F0F2FF]"
          >
            <template #icon>
              <Icon icon="material-symbols:check" class="size-5" />
            </template>
          </Button>
          <Button
            v-else
            @click="setShowInput('desc')"
            v-tooltip.bottom="{
              value: 'Edit group description',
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
            class="touch-target flex gap-4 p-2 rounded-full cursor-pointer hover:scale-110 transition-all duration-500 hover:bg-[#F0F2FF]"
          >
            <template #icon>
              <Icon icon="material-symbols:edit-outline" class="size-5" />
            </template>
          </Button>
        </div>
      </div>
    </div>

    <!-- Media, Links, Docs -->
    <div
      class="px-6 py-4 mb-2 shadow-sm flex items-center justify-between cursor-pointer transition-colors"
    >
      <span class="text-base">Media, links, and docs</span>
      <div class="flex items-center gap-1">
        <span class="text-sm">None</span>
        <Icon icon="carbon:chevron-right" class="text-xl" />
      </div>
    </div>

    <!-- Settings -->
    <div class="flex flex-col mb-2 shadow-sm">
      <div
        class="px-6 py-4 flex items-center justify-between cursor-pointer transition-colors"
      >
        <span class="text-base">Mute notifications</span>
        <div
          class="w-10 h-5 bg-neutral-border rounded-full flex items-center p-1 cursor-pointer"
        >
          <div class="w-4 h-4 rounded-full shadow-sm"></div>
        </div>
      </div>
      <div
        class="px-6 py-4 flex items-center justify-between cursor-pointer transition-colors"
      >
        <span class="text-base">Custom notifications</span>
      </div>
      <div
        class="px-6 py-4 flex items-center justify-between cursor-pointer transition-colors"
      >
        <span class="text-base">Media visibility</span>
      </div>
    </div>

    <!-- Group Settings -->
    <div class="flex flex-col mb-2 shadow-sm">
      <div
        class="px-6 py-4 flex items-center justify-between cursor-pointer transition-colors"
      >
        <div class="flex items-center gap-3">
          <Icon icon="carbon:time" class="text-xl" />
          <span class="text-base">Disappearing messages</span>
        </div>
        <span class="text-sm">Off</span>
      </div>
      <div
        class="px-6 py-4 flex items-center gap-3 cursor-pointer transition-colors hover:bg-neutral-border/50"
      >
        <Icon icon="carbon:settings" class="text-xl" />
        <span class="text-base">Group settings</span>
      </div>
    </div>

    <!-- Participants -->
    <div class="flex flex-col mb-2 shadow-sm pb-2">
      <div class="px-6 py-2 flex items-center justify-between">
        <span class="text-sm"
          >{{ roomStore.roomDetail?.member_count }} participants</span
        >
        <Button
          @click="setShowSearchMember"
          unstyled
          class="touch-target flex gap-4 p-2 rounded-full cursor-pointer hover:scale-110 transition-all duration-500 hover:bg-[#F0F2FF]"
        >
          <template #icon>
            <Icon icon="carbon:search" class="text-xl cursor-pointer" />
          </template>
        </Button>
      </div>

      <!-- Add participant button -->
      <button
        class="px-6 py-3 flex items-center gap-4 cursor-pointer transition-colors hover:bg-neutral-border/50"
      >
        <div class="w-10 h-10 rounded-full flex items-center justify-center">
          <Icon icon="carbon:user-follow" class="text-xl" />
        </div>
        <span class="text-base">Add participant</span>
      </button>

      <!-- Invite via link -->
      <button
        class="px-6 py-3 flex items-center gap-4 cursor-pointer transition-colors mb-2 hover:bg-neutral-border/50"
      >
        <div class="w-10 h-10 rounded-full flex items-center justify-center">
          <Icon icon="carbon:link" class="text-xl" />
        </div>
        <span class="text-base">Invite to group via link</span>
      </button>

      <!-- Member List -->
      <div v-for="member in groupMembers" :key="member.user_id">
        <button
          @click="openProfile(member.user_id)"
          @contextmenu.prevent="toggleContextMember($event, member)"
          class="hover:bg-neutral-border/50 w-full flex items-center gap-4 justify-between cursor-pointer transition-colors rounded-lg px-6 py-3 group"
        >
          <div class="w-full overflow-hidden flex item-centar gap-4">
            <div
              class="w-10 h-10 rounded-full overflow-hidden bg-neutral-bg shrink-0"
            >
              <AvatarImage
                :src="member.avatar_url"
                :alt="`avatar-${member.username}`"
              />
            </div>
            <div class="flex-1 min-w-0 flex flex-col items-start">
              <div
                class="min-w-0 w-full flex justify-between items-center mb-0.5"
              >
                <p class="text-base truncate">
                  {{
                    member.user_id === auth.session?.user?.user_id
                      ? "You"
                      : member.username
                  }}
                </p>
              </div>
              <p v-if="member.is_blocked" class="text-xs text-red-500">
                Blocked
              </p>
            </div>
          </div>
          <div
            :class="`flex flex-col w-fit transition-all ${member.role === 'admin' ? 'items-start' : 'items-end'}`"
          >
            <div
              v-if="member.role === 'admin'"
              class="w-full rounded-xl bg-primary-light flex items-center"
            >
              <span class="text-xs text-neutral-white py-1 px-2">Admin</span>
            </div>
            <span
              v-if="getMemberActions(member).length"
              @click.stop="toggleContextMember($event, member)"
              class="touch-area relative hidden group-hover:block pointer-coarse:block transition-all"
            >
              <Icon
                icon="material-symbols:keyboard-arrow-down-rounded"
                class="size-6"
              />
            </span>
          </div>
        </button>
      </div>
      <div
        v-if="(roomStore.roomDetail?.member_count ?? 0) > 10"
        class="w-full flex items-center py-2"
      >
        <Button
          @click="setShowSearchMember"
          unstyled
          class="w-full! flex! flex-col! gap-4 py-3! p-2 cursor-pointer transition-all duration-500 hover:bg-neutral-border/50"
        >
          <template #default>
            <span class="text-primary-base">{{
              `View All (${roomStore.roomDetail?.member_count ? roomStore.roomDetail?.member_count - 10 : 0} more)`
            }}</span>
          </template>
        </Button>
      </div>
    </div>

    <!-- Danger Zone -->
    <div class="flex flex-col mb-2 shadow-sm">
      <button
        @click="confirmLeave"
        class="px-6 py-4 flex items-center gap-4 cursor-pointer transition-colors text-red-500 hover:bg-red-500/10"
      >
        <Icon icon="carbon:exit" class="text-xl" />
        <span class="text-base">Exit group</span>
      </button>
      <button
        type="button"
        class="px-6 py-4 flex items-center gap-4 cursor-pointer transition-colors text-red-500 hover:bg-red-500/10"
        @click="reportGroup"
      >
        <Icon icon="carbon:warning-alt" class="text-xl" />
        <span class="text-base">Report group</span>
      </button>
    </div>
    <!-- Creator -->
    <div class="px-6 mb-8 wrap-anywhere">
      <p v-if="creatorGroup?.id" class="text-sm font-normal mt-1">
        Created by
        {{
          creatorGroup?.username
            ? getUsername({
                id: creatorGroup.id,
                username: creatorGroup.username,
              })
            : ""
        }},
        {{
          roomStore.roomDetail?.created_at
            ? `on ${dayjs(roomStore.roomDetail?.created_at).format("DD/MM/YYYY [at] h:mm a")}`
            : ""
        }}
      </p>
    </div>
  </div>
  <ImageCropper
    :visible="showCropper"
    :image="cropImage"
    :image-name="selectedFile?.name ?? ''"
    @close="showCropper = false"
    @save="uploadAvatar"
  />
  <DialogSearchMember
    v-model:visible="showSearchMember"
    :room-id="roomStore.roomDetail?.id as string"
    :has-menu="(member) => getMemberActions(member).length > 0"
    @menu="toggleContextMember"
    @open="(member) => openProfile(member.user_id)"
  />

  <!-- In the body, or the list of all members would cover it. -->
  <Teleport to="body">
    <div
      v-if="visibleMenu"
      class="fixed inset-0 z-999"
      @click="visibleMenu = false"
    >
      <div
        class="absolute bg-white text-black rounded-lg shadow-xl border py-1 min-w-56"
        :style="{
          left: `${menuPosition.x}px`,
          top: `${menuPosition.y}px`,
        }"
        @click.stop
      >
        <button
          v-for="item in items"
          :key="item.label"
          @click="
            item.action();
            visibleMenu = false;
          "
          class="w-full px-4 py-2 pointer-coarse:py-2.5 flex items-center gap-3 hover:bg-neutral-100 text-left cursor-pointer"
        >
          <Icon :icon="item.icon" class="text-lg" />

          <span>{{ item.label }}</span>
        </button>
      </div>
    </div>
  </Teleport>
</template>
