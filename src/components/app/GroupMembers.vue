<script setup lang="ts">
import { Button } from "primevue";
import { ref } from "vue";
import ContactList from "./ContactList.vue";
import UsersBadge from "./UsersBadge.vue";
import { Icon } from "@iconify/vue";
import { useRoomStore, type SelectedMember } from "@/stores/room.ts";

const emit = defineEmits<{
  (e: "continue", title: "direct" | "groupMember" | "group"): void;
}>();

const roomStore = useRoomStore();

const search = ref("");
const contactList = ref<InstanceType<typeof ContactList>>();
// Coming back from the next step, these are the ones chosen before.
const selectedUsers = ref<SelectedMember[]>([...roomStore.selectedMembers]);

const selectUser = ({ id, avatar, username }: SelectedMember) => {
  if (selectedUsers.value.some((user) => user.id === id)) return;
  selectedUsers.value.push({ id, avatar, username });
};

const removeSelectedUser = (id: string) => {
  selectedUsers.value = selectedUsers.value.filter((user) => user.id !== id);
};

const continueAction = () => {
  roomStore.setSelectedMembers(selectedUsers.value);
  emit("continue", "group");
};
</script>

<template>
  <div class="px-2 py-5 sm:px-6">
    <div class="px-2 pb-2">
      <UsersBadge
        v-model:search="search"
        @remove="removeSelectedUser"
        @submit="contactList?.findPeople()"
        :data="selectedUsers"
      />
    </div>

    <div class="px-2 overflow-hidden">
      <ContactList
        ref="contactList"
        class="max-h-72"
        for-group
        :search="search"
        @select="selectUser"
      />
    </div>

    <div
      v-if="selectedUsers.length > 0"
      class="px-2 w-full flex justify-end"
    >
      <Button
        @click="continueAction"
        unstyled
        class="flex gap-4 p-2 my-1 pointer-coarse:min-h-11 items-center rounded-xl cursor-pointer"
      >
        <template #default>
          <div class="flex gap-2">
            <span>Continue</span>
            <span>
              <Icon icon="material-symbols:arrow-right-alt" class="size-6" />
            </span>
          </div>
        </template>
      </Button>
    </div>
  </div>
</template>
