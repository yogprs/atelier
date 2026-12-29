<script setup lang="ts">
import { ref, watch, onMounted } from "vue";
import { Dialog, Button, InputText, Textarea, useToast } from "primevue";
import { Icon } from "@iconify/vue";
import AvatarImage from "./AvatarImage.vue";
import apiClient, { getErrorReason } from "@/lib/apiClient";
import { MAX_FILE_SIZE } from "@/services/upload/uploadService";
import { useAuthStore } from "@/stores/auth";
import type { ApiResponse } from "@/types/general";
import type { OwnProfile } from "@/types/user";
import { getPictureProblem } from "@/utils/pictureCheck";
import { useBackCloses } from "@/composables/useBackCloses";

const visible = defineModel<boolean>("visible", {
  default: false,
});

const emit = defineEmits(["profileUpdated"]);

useBackCloses(visible);

const toast = useToast();
const auth = useAuthStore();
const isLoading = ref(false);
const userProfile = ref<Partial<OwnProfile>>({});

const form = ref({
  username: "",
  about: "",
});

const fileInput = ref<HTMLInputElement | null>(null);
const avatarPreview = ref<string | null>(null);
const avatarFile = ref<File | null>(null);

/** Show the profile as it was loaded last. */
const resetForm = () => {
  avatarFile.value = null;
  form.value.username = userProfile.value.username ?? "";
  form.value.about = userProfile.value.about ?? "";
  avatarPreview.value = userProfile.value.avatar ?? null;
};

const getProfile = async () => {
  if (!auth.session?.user?.user_id) return;
  try {
    const response = await apiClient.get<ApiResponse<OwnProfile>>("/users/me");
    const old = userProfile.value;
    const profile = response.data as OwnProfile;
    userProfile.value = profile;

    // On a slow connection someone can be typing already. Keep what they changed.
    if (form.value.username === (old.username ?? "")) {
      form.value.username = profile.username;
    }
    if (form.value.about === (old.about ?? "")) {
      form.value.about = profile.about ?? "";
    }
    if (!avatarFile.value) avatarPreview.value = profile.avatar ?? null;
  } catch (error) {
    console.error(error);
  }
};

watch(visible, (newVal) => {
  if (newVal) {
    resetForm();
    getProfile();
  }
});

const triggerFileInput = () => {
  fileInput.value?.click();
};

const handleFileChange = async (event: Event) => {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  // Or choosing the same file again would do nothing.
  target.value = "";
  if (!file) return;

  const problem = await getPictureProblem(file, MAX_FILE_SIZE);
  if (problem) {
    toast.add({ severity: "warn", summary: problem, life: 5000 });
    return;
  }

  avatarFile.value = file;
  const reader = new FileReader();
  reader.onload = (e) => {
    avatarPreview.value = e.target?.result as string;
  };
  reader.readAsDataURL(file);
};

const showError = (detail: string) => {
  toast.add({
    severity: "error",
    summary: "Failed to update profile.",
    detail,
    life: 5000,
  });
};

const saveProfile = async () => {
  // Only send what changed. An empty about comes from the server as null.
  const profilePayload: { username?: string; about?: string } = {};
  const username = form.value.username.trim();
  if (username !== (userProfile.value.username ?? "")) {
    profilePayload.username = username;
  }
  if (form.value.about !== (userProfile.value.about ?? "")) {
    profilePayload.about = form.value.about;
  }

  if (profilePayload.username !== undefined && username.length < 3) {
    showError("Username needs at least 3 characters.");
    return;
  }

  isLoading.value = true;
  try {
    // 1. Update text profile
    if (Object.keys(profilePayload).length > 0) {
      await apiClient.patch("/users/info", profilePayload);
    }

    // 2. Update avatar if a new file is selected
    if (avatarFile.value) {
      const formData = new FormData();
      formData.append("avatar", avatarFile.value);
      await apiClient.patch("/users/avatar", formData);
    }

    await getProfile();
    emit("profileUpdated");
    visible.value = false;
  } catch (error) {
    console.error("Failed to update profile", error);
    showError(getErrorReason(error));
  } finally {
    isLoading.value = false;
  }
};

onMounted(() => {
  getProfile();
});
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    header="Edit Profile"
    :style="{ width: '400px' }"
    :pt="{
      root: 'bg-white/90! rounded-2xl! shadow-2xl! border border-neutral-100! text-black! max-w-[calc(100vw-2rem)]',
      header: 'px-6 pt-6 pb-4 border-b border-neutral-100!',
      content: 'px-6 py-4',
      footer: 'px-6 pb-6 pt-2',
    }"
  >
    <div class="flex flex-col gap-6">
      <!-- Avatar Section -->
      <div class="flex flex-col items-center gap-3 mt-2">
        <div
          class="relative w-28 h-28 rounded-full overflow-hidden border-4 border-neutral-50 shadow-sm group cursor-pointer hover:border-primary-100 transition-colors duration-300"
          @click="triggerFileInput"
        >
          <AvatarImage :src="avatarPreview" alt="Avatar" />

          <!-- Hover Overlay -->
          <div
            class="absolute inset-0 bg-black/40 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 pointer-coarse:top-auto pointer-coarse:py-1 pointer-coarse:opacity-100 transition-opacity duration-300 backdrop-blur-[1px]"
          >
            <Icon
              icon="lucide:camera"
              class="size-6 pointer-coarse:size-5 text-white mb-1 pointer-coarse:mb-0"
            />
            <span
              class="text-white text-xs font-medium pointer-coarse:hidden"
              >Change</span
            >
          </div>
        </div>
        <input
          type="file"
          ref="fileInput"
          class="hidden"
          accept="image/jpeg,image/png,image/webp"
          @change="handleFileChange"
        />
        <p class="text-xs text-neutral-400">Allowed formats: JPG, PNG, WebP</p>
      </div>

      <!-- Form Section -->
      <div class="flex flex-col gap-5">
        <div class="flex flex-col gap-1.5">
          <label for="username" class="text-sm font-medium text-neutral-700"
            >Username</label
          >
          <InputText
            id="username"
            v-model="form.username"
            maxlength="50"
            placeholder="Enter username"
            class="w-full p-2.5 rounded-lg border-neutral-200 focus:border-primary-base focus:ring-1 focus:ring-primary-base transition-all"
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="about" class="text-sm font-medium text-neutral-700"
            >About</label
          >
          <Textarea
            id="about"
            v-model="form.about"
            rows="4"
            maxlength="500"
            placeholder="Tell us about yourself"
            class="w-full p-2.5 rounded-lg border-neutral-200 focus:border-primary-base focus:ring-1 focus:ring-primary-base transition-all resize-none"
          />
        </div>
      </div>
    </div>

    <template #footer>
      <div class="flex justify-end gap-3 w-full">
        <Button
          label="Cancel"
          text
          class="text-neutral-500 hover:text-neutral-700 hover:bg-neutral-50 px-4 py-2 rounded-lg font-medium transition-colors"
          @click="visible = false"
        />
        <Button
          label="Save Changes"
          :loading="isLoading"
          class="bg-primary-base text-white hover:bg-primary-600 px-5 py-2 rounded-lg font-medium transition-colors shadow-sm"
          @click="saveProfile"
        />
      </div>
    </template>
  </Dialog>
</template>
