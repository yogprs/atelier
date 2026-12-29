<script setup lang="ts">
import DialogEditProfile from "./DialogEditProfile.vue";
import { useAuthStore } from "@/stores/auth";
import { useProfileStore } from "@/stores/profile";
import { Icon } from "@iconify/vue";
import {
  Button,
  Popover,
  ToggleSwitch,
  Divider,
  useConfirm,
  useToast,
} from "primevue";
import AvatarImage from "./AvatarImage.vue";
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

const route = useRoute();
const router = useRouter();

const auth = useAuthStore();
const toast = useToast();
const confirm = useConfirm();

const own = useProfileStore();
const profile = computed(() => own.profile);
const currentRoute = computed(() => route.path);

const getProfile = () => own.load().catch(console.error);

const menus = computed(() => [
  {
    name: "Chats",
    icon: "ic:outline-chat",
    iconActive: "ic:baseline-chat",
    path: "/app/chats",
    open: () => router.push("/app/chats"),
  },
  {
    name: "Calls",
    icon: "material-symbols:call-outline",
    iconActive: "material-symbols:call",
    path: "/app/calls",
  },
  ...(own.isStaff
    ? [
        {
          name: "Reports",
          icon: "material-symbols:flag-outline",
          iconActive: "material-symbols:flag",
          path: "/app/reports",
          open: () => router.push({ name: "reportsView" }),
        },
      ]
    : []),
]);

const op = ref();
const notificationsEnabled = ref(true);
const showEditProfile = ref(false);

const toggleProfileMenu = (event: Event) => {
  op.value.toggle(event);
};

const openEditProfile = () => {
  op.value.hide();
  showEditProfile.value = true;
};

const openBlocked = () => {
  op.value.hide();
  router.push({ name: "blockedView" });
};

const loggingOut = ref(false);

const handleLogout = async () => {
  if (loggingOut.value) return;
  loggingOut.value = true;
  const done = await auth.logout();
  loggingOut.value = false;
  if (done) return;

  toast.add({
    severity: "error",
    summary: "Could not log out. You are still signed in.",
    detail: "Check your connection and try again.",
    life: 5000,
  });
};

const logoutEverywhere = async () => {
  if (loggingOut.value) return;
  loggingOut.value = true;
  const done = await auth.logoutEverywhere();
  loggingOut.value = false;
  if (done) return;

  toast.add(
    auth.isAuthenticated
      ? {
          severity: "error",
          summary: "Could not log out. You are still signed in everywhere.",
          detail: "Check your connection and try again.",
          life: 5000,
        }
      : {
          severity: "warn",
          summary: "Your session here had already ended.",
          detail: "Log in again to log out your other devices.",
          life: 8000,
        },
  );
};

const confirmLogoutEverywhere = () => {
  op.value.hide();
  confirm.require({
    header: "Log out of all devices?",
    message:
      "You will have to log in again on every phone and browser, including this one.",
    accept: logoutEverywhere,
    defaultFocus: "reject",
    rejectProps: {
      label: "Cancel",
      severity: "secondary",
      text: true,
      class: "text-neutral-600!",
    },
    acceptProps: { label: "Log out", severity: "danger" },
  });
};

onMounted(() => {
  getProfile();
});
</script>

<template>
  <nav
    class="w-full max-w-20 h-full shrink-0 text-black bg-neutral-white shadow-xl max-sm:h-auto max-sm:max-w-none max-sm:border-t max-sm:border-neutral-border max-sm:pb-(--safe-bottom)"
  >
    <div
      class="flex flex-col justify-between h-full items-center max-sm:flex-row max-sm:justify-around"
    >
      <div class="flex flex-col gap-2 p-4 max-sm:contents">
        <div :key="index" v-for="(menu, index) in menus">
          <Button
            unstyled
            :aria-label="menu.name"
            @click="menu.open?.()"
            v-tooltip.right="{
              value: menu.name,
              pt: {
                arrow: {
                  style: {
                    borderBottomColor: 'var(--p-primary-color)',
                  },
                },
                text: 'bg-primary! text-primary-contrast! text-sm! font-regular!',
              },
            }"
            :class="`flex items-center justify-center p-2 rounded-full cursor-pointer hover:scale-110 transition-all duration-500 group hover:bg-[#F0F2FF] ${currentRoute.includes(menu.path) ? 'bg-[#F0F2FF]' : ''}`"
          >
            <template #icon>
              <div class="p-1">
                <Icon
                  :icon="
                    currentRoute.includes(menu.path)
                      ? menu.iconActive
                      : menu.icon
                  "
                  :class="`size-6 group-hover:text-primary-base ${
                    currentRoute.includes(menu.path)
                      ? 'text-primary-base'
                      : 'text-neutral-textMuted'
                  }`"
                />
              </div>
            </template>
          </Button>
        </div>
      </div>
      <div class="py-2">
        <Button
          unstyled
          @click="toggleProfileMenu"
          v-tooltip.right="{
            value: 'You',
            pt: {
              arrow: {
                style: {
                  borderBottomColor: 'var(--p-primary-color)',
                },
              },
              text: 'bg-primary! text-primary-contrast! text-sm! font-regular!',
            },
          }"
          :class="`flex items-center justify-center p-2 rounded-full cursor-pointer hover:scale-110 transition-all duration-500 group hover:bg-[#F0F2FF] overflow-hidden`"
        >
          <div class="overflow-hidden rounded-full size-8">
            <AvatarImage
              v-if="profile"
              :src="profile.avatar"
              :alt="`profile-${profile.username}`"
            />
          </div>
        </Button>

        <Popover
          ref="op"
          :pt="{
            root: 'rounded-xl! shadow-xl! border border-neutral-100! bg-white!',
          }"
        >
          <div
            class="flex max-h-[calc(100dvh-7rem)] w-64 flex-col gap-1 overflow-y-auto p-2"
          >
            <div class="px-2 py-3 mb-1">
              <p class="text-sm font-semibold text-neutral-800 wrap-anywhere">
                {{ profile?.username || "User" }}
              </p>
              <p class="text-xs text-neutral-500 wrap-anywhere">
                {{ profile?.email || "user@example.com" }}
              </p>
            </div>

            <div class="flex flex-col gap-1">
              <Button
                unstyled
                @click="openEditProfile"
                class="flex items-center gap-3 p-2 pointer-coarse:min-h-11 rounded-lg hover:bg-[#F0F2FF] hover:text-primary-base transition-colors w-full text-left cursor-pointer group"
              >
                <Icon
                  icon="lucide:user-pen"
                  class="text-neutral-500 size-4 group-hover:text-primary-base"
                />
                <span
                  class="text-sm font-medium text-neutral-700 group-hover:text-primary-base"
                  >Edit Profile</span
                >
              </Button>
              <Button
                unstyled
                @click="openBlocked"
                class="flex items-center gap-3 p-2 pointer-coarse:min-h-11 rounded-lg hover:bg-[#F0F2FF] hover:text-primary-base transition-colors w-full text-left cursor-pointer group"
              >
                <Icon
                  icon="lucide:ban"
                  class="text-neutral-500 size-4 group-hover:text-primary-base"
                />
                <span
                  class="text-sm font-medium text-neutral-700 group-hover:text-primary-base"
                  >Blocked people</span
                >
              </Button>
              <Button
                unstyled
                class="flex items-center gap-3 p-2 pointer-coarse:min-h-11 rounded-lg hover:bg-[#F0F2FF] hover:text-primary-base transition-colors w-full text-left cursor-pointer group"
              >
                <Icon
                  icon="lucide:credit-card"
                  class="text-neutral-500 size-4 group-hover:text-primary-base"
                />
                <span
                  class="text-sm font-medium text-neutral-700 group-hover:text-primary-base"
                  >Manage Subscription</span
                >
              </Button>

              <div
                class="flex items-center justify-between p-2 pointer-coarse:min-h-11 rounded-lg hover:bg-[#F0F2FF] transition-colors w-full text-left group"
              >
                <div class="flex items-center gap-3">
                  <Icon
                    icon="lucide:bell"
                    class="text-neutral-500 size-4 group-hover:text-primary-base"
                  />
                  <span
                    class="text-sm font-medium text-neutral-700 group-hover:text-primary-base"
                    >Notifications</span
                  >
                </div>
                <ToggleSwitch
                  v-model="notificationsEnabled"
                  :pt="{ root: 'scale-75 origin-right' }"
                />
              </div>

              <Button
                unstyled
                class="flex items-center justify-between p-2 pointer-coarse:min-h-11 rounded-lg hover:bg-[#F0F2FF] hover:text-primary-base transition-colors w-full text-left cursor-pointer group"
              >
                <div class="flex items-center gap-3">
                  <Icon
                    icon="lucide:globe"
                    class="text-neutral-500 size-4 group-hover:text-primary-base"
                  />
                  <span
                    class="text-sm font-medium text-neutral-700 group-hover:text-primary-base"
                    >Language</span
                  >
                </div>
                <span class="text-xs font-semibold text-primary-base"
                  >English</span
                >
              </Button>

              <Button
                unstyled
                class="flex items-center gap-3 p-2 pointer-coarse:min-h-11 rounded-lg hover:bg-[#F0F2FF] hover:text-primary-base transition-colors w-full text-left cursor-pointer group"
              >
                <Icon
                  icon="lucide:history"
                  class="text-neutral-500 size-4 group-hover:text-primary-base"
                />
                <span
                  class="text-sm font-medium text-neutral-700 group-hover:text-primary-base"
                  >Transaction History</span
                >
              </Button>
            </div>

            <Divider class="my-1" />

            <div class="flex flex-col">
              <Button
                unstyled
                @click="handleLogout"
                class="flex items-center gap-3 p-2 pointer-coarse:min-h-11 rounded-lg hover:bg-red-50 text-red-500 transition-colors w-full text-left cursor-pointer group"
              >
                <Icon icon="lucide:log-out" class="size-4" />
                <span class="text-sm font-medium">Logout</span>
              </Button>
              <Button
                unstyled
                @click="confirmLogoutEverywhere"
                class="flex items-center gap-3 p-2 pointer-coarse:min-h-11 rounded-lg hover:bg-red-50 text-red-500 transition-colors w-full text-left cursor-pointer group"
              >
                <Icon icon="lucide:monitor-smartphone" class="size-4" />
                <span class="text-sm font-medium">Log out of all devices</span>
              </Button>
            </div>
          </div>
        </Popover>
      </div>
    </div>

    <!-- Edit Profile Dialog -->
    <DialogEditProfile v-model:visible="showEditProfile" @profile-updated="getProfile" />
  </nav>
</template>

<style scoped>
.p-popover.p-popover-flipped::before,
.p-popover.p-popover-flipped::after {
  border-color: white !important;
}
</style>
