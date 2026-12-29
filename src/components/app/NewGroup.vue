<script setup lang="ts">
import { onUnmounted, reactive, ref } from "vue";
import AvatarImage from "./AvatarImage.vue";
import ImageCropper from "./ImageCropper.vue";
import { Icon } from "@iconify/vue";
import { Button, InputText, Message, ToggleSwitch, useToast } from "primevue";
import { Form, type FormSubmitEvent } from "@primevue/forms";
import { zodResolver } from "@primevue/forms/resolvers/zod";
import z from "@/lib/zod";
import type { BodyCreateGroup } from "@/types/room.ts";
import apiClient, { ApiError, getErrorReason } from "@/lib/apiClient.ts";
import type { ApiResponse } from "@/types/general.ts";
import { useRoomStore } from "@/stores/room.ts";
import { getPictureProblem, PICTURE_TYPES } from "@/utils/pictureCheck.ts";

const emit = defineEmits<{
  (e: "visible", visible: boolean): void;
}>();

const roomStore = useRoomStore();
const toast = useToast();

const fileInput = ref<HTMLInputElement | null>(null);
const previewImage = ref<string | null>(null);
/** The chosen file, and the part of it that becomes the picture. */
const selectedFile = ref<File | null>(null);
const avatarFile = ref<File | null>(null);
const creating = ref<boolean>(false);
const showCropper = ref<boolean>(false);
const cropImage = ref<string>("");
const initialValues = reactive({
  nameGroup: "",
  aboutGroup: "",
  isPrivate: false,
});

const resolver = ref(
  zodResolver(
    z.object({
      nameGroup: z
        .string()
        .trim()
        .min(1, { message: "Group Name is Required." })
        .min(3, { message: "Minimum 3 characters." })
        .max(100, { message: "Maximum 100 characters." }),
      aboutGroup: z
        .string()
        .max(500, { message: "Maximum 500 characters." })
        .optional(),
      isPrivate: z.boolean(),
    }),
  ),
);

const openFilePicker = () => {
  fileInput.value?.click();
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

/** Sent once there is a group to give it to. */
const chooseAvatar = (file: File) => {
  if (previewImage.value) URL.revokeObjectURL(previewImage.value);
  avatarFile.value = file;
  previewImage.value = URL.createObjectURL(file);
  showCropper.value = false;
};

const uploadAvatar = async (groupId: string, file: File) => {
  const formData = new FormData();
  formData.append("avatar", file);
  try {
    await apiClient.patch(`/room/avatar/${groupId}`, formData);
  } catch (error) {
    console.error(error);
    toast.add({
      severity: "warn",
      summary: "The group was created without its picture.",
      detail: getErrorReason(error),
      life: 5000,
    });
  }
};

const onFormSubmit = async ({ valid, values }: FormSubmitEvent) => {
  if (!valid || creating.value) return;
  let body: BodyCreateGroup = {
    name: values?.nameGroup.trim(),
    room_type: "group",
    is_private: values?.isPrivate,
    members: roomStore.selectedMembers.map((member) => member.id),
  };

  if (values?.aboutGroup) {
    body.description = values?.aboutGroup;
  }

  creating.value = true;
  await createGroup(body);
  creating.value = false;
};

const createGroup = async (body: BodyCreateGroup): Promise<void> => {
  try {
    const response = await apiClient.post<ApiResponse>("/room/", body);
    const id = response.data as string;

    if (avatarFile.value) await uploadAvatar(id, avatarFile.value);

    roomStore.setSelectedRoom({
      id,
      targetUserId: null,
      roomType: "group",
    });

    roomStore.setUpdated(true, "create");

    emit("visible", false);
  } catch (error) {
    console.error(error);
    toast.add({
      severity: "error",
      summary: "Failed to create the group.",
      detail:
        // People cannot be added by someone they blocked.
        error instanceof ApiError && error.status === 403
          ? "One of the people you chose cannot be added."
          : getErrorReason(error),
      life: 5000,
    });
  }
};

onUnmounted(() => {
  URL.revokeObjectURL(cropImage.value);
  if (previewImage.value) URL.revokeObjectURL(previewImage.value);
});
</script>

<template>
  <div class="p-2 sm:px-6">
    <Form
      v-slot="$form"
      :initialValues
      :resolver
      @submit="onFormSubmit"
      class="flex flex-col items-center py-6 px-4 mb-2"
    >
      <div
        @click="openFilePicker"
        class="w-48 h-48 rounded-full overflow-hidden mb-5 bg-neutral-border shrink-0 relative group cursor-pointer"
      >
        <AvatarImage :src="previewImage" alt="Group Avatar" kind="group" />
        <div
          class="absolute inset-0 bg-black/40 hidden group-hover:flex items-center justify-center transition-all pointer-coarse:top-auto pointer-coarse:flex pointer-coarse:py-2"
        >
          <div class="flex flex-col items-center text-white">
            <Icon icon="carbon:camera" class="text-xl mb-1 pointer-coarse:mb-0" />
            <span class="text-xs pointer-coarse:hidden">{{
              `${avatarFile ? "Change" : "Add"} group avatar`
            }}</span>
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

      <div class="flex flex-col w-full gap-3">
        <div class="w-full">
          <InputText
            name="nameGroup"
            type="text"
            placeholder="Group name"
            class="flex-1 bg-transparent border-0 shadow-none! text-black/70! placeholder:text-black/50!"
            size="small"
            fluid
            :pt="{
              root: {
                class:
                  'bg-neutral-bg! border-t-transparent! rounded-none! border-x-transparent! border-b! border-b-neutral-300! text-black/70! placeholder:text-black/50! ',
              },
            }"
          />
          <!-- {{ $form.nameGroup }} -->
          <Message
            v-if="$form.nameGroup?.invalid"
            severity="error"
            size="small"
            variant="simple"
            >{{ $form.nameGroup.error?.message }}</Message
          >
        </div>

        <div class="w-full">
          <InputText
            name="aboutGroup"
            type="text"
            placeholder="Group Description"
            class="flex-1 bg-transparent border-0 shadow-none! text-black/70! placeholder:text-black/50!"
            size="small"
            fluid
            :pt="{
              root: {
                class:
                  'bg-neutral-bg! border-t-transparent! rounded-none! border-x-transparent! border-b! border-b-neutral-300! text-black/70! placeholder:text-black/50! ',
              },
            }"
          />
          <Message
            v-if="$form.aboutGroup?.invalid"
            severity="error"
            size="small"
            variant="simple"
            >{{ $form.aboutGroup.error?.message }}</Message
          >
        </div>
      </div>

      <div class="flex w-full pt-4">
        <label class="text-black font-medium text-sm" for="isPrivate"
          >Private:</label
        >
        <ToggleSwitch
          input-id="isPrivate"
          name="isPrivate"
          :pt="{ root: 'scale-75 origin-right' }"
        />
      </div>

      <div class="w-full flex justify-end pt-2">
        <Button
          type="submit"
          unstyled
          :disabled="creating"
          class="flex gap-4 p-2 my-1 pointer-coarse:min-h-11 items-center rounded-xl cursor-pointer disabled:cursor-default disabled:opacity-50"
        >
          <template #default>
            <div class="flex gap-2">
              <span>{{ creating ? "Creating..." : "Create Group" }}</span>
              <span>
                <Icon icon="material-symbols:check" class="size-6" />
              </span>
            </div>
          </template>
        </Button>
      </div>
    </Form>
  </div>

  <ImageCropper
    :visible="showCropper"
    :image="cropImage"
    :image-name="selectedFile?.name ?? ''"
    @close="showCropper = false"
    @save="chooseAvatar"
  />
</template>

<style scoped></style>
