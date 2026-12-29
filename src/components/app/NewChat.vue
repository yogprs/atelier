<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { useSearchHint } from "@/composables/useSearchHint";
import { useRoomStore } from "@/stores/room";
import type { Person } from "@/types/user";
import { Icon } from "@iconify/vue";
import { Form } from "@primevue/forms";
import { Button, InputGroup, InputText } from "primevue";
import ContactList from "./ContactList.vue";

const emit = defineEmits<{
  (e: "change-type", title: "direct" | "groupMember" | "group"): void;
  (e: "visible", visible: boolean): void;
}>();

const roomStore = useRoomStore();
const router = useRouter();

const searchHint = useSearchHint();
const search = ref("");
const contactList = ref<InstanceType<typeof ContactList>>();

const handleNewGroup = () => {
  emit("change-type", "groupMember");
};

const openPerson = (person: Person) => {
  // Show who it is first, when they were found by name and are not saved.
  if (person.is_contact) roomStore.openDirectChat(person.id);
  else router.push({ name: "personView", params: { id: person.id } });

  emit("visible", false);
};
</script>

<template>
  <div class="px-2 py-5 sm:px-6">
    <Form class="h-12.5 px-2" @submit="contactList?.findPeople()">
      <InputGroup
        class="bg-neutral-inputBg! border border-neutral-300 text-neutral-400! rounded-xl h-12 overflow-hidden px-2 items-center shadow"
      >
        <Button
          type="submit"
          unstyled
          aria-label="Find on Atelier"
          class="touch-target flex gap-4 p-2 my-1 pointer-coarse:my-0 items-center rounded-xl cursor-pointer"
        >
          <template #icon>
            <span>
              <Icon icon="material-symbols:search" class="size-6" />
            </span>
          </template>
        </Button>

        <InputText
          v-model="search"
          name="search"
          type="text"
          fluid
          :placeholder="searchHint"
          aria-label="Search people"
          autocomplete="off"
          maxlength="100"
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

    <div class="px-2">
      <Button
        @click="handleNewGroup"
        unstyled
        class="w-full bg-neutral-inputBg border border-neutral-300 hover:bg-neutral-border/50 hover:border-secondary-light shadow transition-all duration-500 cursor-pointer rounded-xl my-4"
      >
        <div class="relative flex flex-row gap-2 items-center py-2 px-4">
          <div
            class="size-10 relative rounded-full bg-primary-lighter text-white"
          >
            <div class="p-2">
              <Icon icon="ion:people" class="size-6" />
            </div>
            <div
              class="absolute right-0 bottom-0 w-3 h-3 bg-primary-lighter rounded-lg flex justify-center items-center outline-2 outline-neutral-border"
            >
              <Icon icon="material-symbols:add" class="size-3" />
            </div>
          </div>
          <span class="text-sm font-medium">New Group</span>
        </div>
      </Button>
    </div>

    <div class="px-2 overflow-hidden">
      <ContactList
        ref="contactList"
        class="max-h-84"
        :search="search"
        @select="openPerson"
      />
    </div>
  </div>
</template>
