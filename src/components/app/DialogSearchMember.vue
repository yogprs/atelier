<script setup lang="ts">
import { useRoomStore } from "@/stores/room";
import type { RoomMember } from "@/types/room";
import { Icon } from "@iconify/vue";
import { Form } from "@primevue/forms";
import { Button, InputGroup, InputText } from "primevue";
import AvatarImage from "./AvatarImage.vue";
import { useEscape } from "@/composables/useEscape";
import { computed, ref, Teleport, Transition, watch } from "vue";

interface Props {
  roomId: string;
  persistent?: boolean;
  /** Whether there is a menu for this member. */
  hasMenu?: (member: RoomMember) => boolean;
}

const props = withDefaults(defineProps<Props>(), {
  persistent: false,
});

const emit = defineEmits<{
  (e: "menu", event: MouseEvent, member: RoomMember): void;
  (e: "open", member: RoomMember): void;
}>();

const visible = defineModel<boolean>("visible", {
  default: false,
});

const roomStore = useRoomStore();
// const groupDetail = ref<RoomDetail>();
const searchModel = ref<string>("");

const groupedUsers = computed(() => {
  const query = searchModel.value.trim().toLowerCase();

  const sorted = (roomStore.roomDetail?.members ?? [])
    .filter((member) => member.username.toLowerCase().includes(query))
    .sort((a, b) => a.username.localeCompare(b.username));

  return sorted.reduce(
    (groups, user) => {
      const letter = user.username.charAt(0).toUpperCase();

      if (!groups[letter]) {
        groups[letter] = [];
      }

      groups[letter].push(user);

      return groups;
    },
    {} as Record<string, RoomMember[]>,
  );
});

const close = () => {
  visible.value = false;
};

const onBackdropClick = () => {
  if (!props.persistent) {
    close();
  }
};

useEscape(visible, onBackdropClick);

// const getRoomDetail = async () => {
//   if (!props.roomId) return;
//   try {
//     const response = await apiClient.get<ApiResponse<RoomDetail>>(
//       `/room/${props.roomId}`,
//     );

//     groupDetail.value = response.data;
//   } catch (error) {
//     console.error(error);
//   }
// };

watch(
  () => visible.value,
  () => {
    if (!visible.value) return;

    searchModel.value = "";
    // getRoomDetail();
    roomStore.getRoomDetail(props.roomId);
  },
  {
    immediate: true,
  },
);
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 scale-95"
      enter-to-class="opacity-100 scale-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100 scale-100"
      leave-to-class="opacity-0 scale-95"
    >
      <div
        v-if="visible"
        class="fixed inset-x-0 top-0 z-50 flex h-(--visible-height) items-center justify-center bg-black/50 p-4 text-black"
        @click.self="onBackdropClick"
      >
        <div
          class="max-h-full w-full max-w-lg overflow-y-auto rounded-xl bg-neutral-bg shadow-xl"
          role="dialog"
          aria-modal="true"
        >
          <!-- Header -->
          <div class="flex items-center px-4 pt-4 sm:px-8">
            <button
              class="touch-target flex p-2 hover:bg-neutral-border/50 rounded-full cursor-pointer"
              @click="close"
            >
              <span>
                <Icon icon="material-symbols:close" />
              </span>
            </button>

            <div class="flex items-center justify-between p-4">
              <h2 class="text-lg font-semibold">Search members</h2>
            </div>
          </div>

          <div class="pt-5">
            <Form class="h-12.5 px-4 sm:px-8">
              <InputGroup
                class="bg-neutral-inputBg! border border-neutral-300 text-neutral-400! rounded-xl h-12 overflow-hidden px-2 items-center shadow"
              >
                <Button
                  unstyled
                  class="flex gap-4 p-2 my-1 items-center rounded-xl"
                >
                  <template #icon>
                    <span>
                      <Icon icon="material-symbols:search" class="size-6" />
                    </span>
                  </template>
                </Button>

                <InputText
                  v-model="searchModel"
                  name="search"
                  type="text"
                  fluid
                  placeholder="Search members..."
                  aria-label="Search members"
                  autocomplete="off"
                  size="small"
                  class="flex-1 bg-transparent border-0 shadow-none text-black/70! placeholder:text-black/50!"
                  :pt="{
                    root: {
                      class:
                        '!bg-transparent !border-0 !shadow-none focus:!ring-0 px-3',
                    },
                  }"
                />
              </InputGroup>
            </Form>
          </div>
          <div class="overflow-hidden pt-5 pb-1 rounded-b-xl">
            <div
              class="scroll-user bg-neutral-inputBg h-fit max-h-112 overflow-y-auto"
            >
              <p
                v-if="!Object.keys(groupedUsers).length"
                role="status"
                class="px-4 py-6 text-center text-sm text-neutral-500"
              >
                No members found.
              </p>

              <div
                v-for="(members, letter) in groupedUsers"
                :key="letter"
                class="sm:px-8"
              >
                <div class="px-4 py-2 text-sm font-semibold text-neutral-500">
                  {{ letter }}
                </div>

                <div v-for="member in members" :key="member.user_id">
                  <Button
                    unstyled
                    class="group w-full rounded-xl hover:bg-neutral-border/50 transition-colors cursor-pointer"
                    @click="emit('open', member)"
                    @contextmenu.prevent="emit('menu', $event, member)"
                  >
                    <div class="relative flex items-center gap-3 px-4 py-3">
                      <div
                        class="size-10 shrink-0 rounded-full bg-primary-lighter text-white flex items-center justify-center overflow-hidden"
                      >
                        <!-- <Icon icon="ion:people" class="size-6" /> -->
                        <AvatarImage
                          :src="member.avatar_url"
                          :alt="`avatar-${member.username}`"
                        />
                      </div>

                      <div class="flex flex-col items-start min-w-0">
                        <p class="max-w-full text-sm font-medium truncate">
                          {{ member.username }}
                        </p>
                        <p v-if="member.is_blocked" class="text-xs text-red-500">
                          Blocked
                        </p>
                      </div>

                      <div class="ml-auto flex shrink-0 items-center gap-2">
                        <span
                          v-if="member.role === 'admin'"
                          class="rounded-xl bg-primary-light px-2 py-1 text-xs text-neutral-white"
                        >
                          Admin
                        </span>
                        <span
                          v-if="props.hasMenu?.(member)"
                          class="touch-area relative hidden group-hover:block pointer-coarse:block"
                          @click.stop="emit('menu', $event, member)"
                        >
                          <Icon
                            icon="material-symbols:keyboard-arrow-down-rounded"
                            class="size-6"
                          />
                        </span>
                      </div>
                    </div>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.scroll-user::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

.scroll-user::-webkit-scrollbar-track {
  background: #f1f1f1;
  border-radius: 4px;
}

.scroll-user::-webkit-scrollbar-thumb {
  background: #888;
  border-radius: 4px;
}

.scroll-user::-webkit-scrollbar-thumb:hover {
  background: #555;
}
</style>
