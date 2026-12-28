import { onUnmounted, watch } from "vue";
import { useRoute, useRouter, type RouteLocationRaw } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import { useRoomStore, type SelectedRoom } from "@/stores/room";

/** The screens where the list and the chat take turns, `max-md` in the styles. */
const phone = window.matchMedia("(width < 48rem)");

const LIST = { name: "chatsView" };

/** Kept with the entry in the history, because each of them can be another chat. */
const chatState = () => ({
  chat: { ...useRoomStore().selectedRoom },
  chatOf: useAuthStore().user?.user_id,
});

const chatRoute = () => ({
  ...LIST,
  query: { view: "chat" },
  state: chatState(),
});

/** Where to go to see the chat that was just selected. */
export const openChatRoute = (): RouteLocationRaw =>
  phone.matches ? chatRoute() : LIST;

/**
 * On a phone the open chat covers the list, so it gets a place of its own in the
 * history. Going back then shows the list, instead of leaving the app.
 */
export function useChatPage() {
  const route = useRoute();
  const router = useRouter();
  const auth = useAuthStore();
  const roomStore = useRoomStore();

  const isChatPage = () => route.query.view === "chat";
  const isOpen = () => roomStore.selectedRoom !== null;

  const enter = () => {
    if (phone.matches && isOpen() && !isChatPage()) router.push(chatRoute());
  };

  /** Select the chat that belongs to this entry of the history. */
  const restore = () => {
    const { chat, chatOf } = window.history.state ?? {};
    if (!chat || chatOf !== auth.user?.user_id) return;
    roomStore.setSelectedRoom(chat as SelectedRoom);
  };

  const leave = () => {
    // After a logout the login page follows.
    if (!isChatPage() || !auth.isAuthenticated) return;
    const isAfterList =
      window.history.state?.back === router.resolve(LIST).fullPath;
    if (isAfterList) router.back();
    else router.replace(LIST);
  };

  // The address decides what a phone shows first.
  if (isChatPage()) restore();
  else if (phone.matches) roomStore.setSelectedRoom(null);
  if (!isOpen()) leave();

  watch(isOpen, (open) => (open ? enter() : leave()));

  // A new chat gets its room with the first message, and a group can open another one.
  watch(
    () => roomStore.selectedRoom,
    () => {
      if (!isOpen() || !isChatPage()) return;
      window.history.replaceState(
        { ...window.history.state, ...chatState() },
        "",
      );
    },
  );

  watch(
    () => route.query.view,
    () => {
      // Another page was opened, this chat is still the one to come back to.
      if (route.name !== LIST.name) return;
      if (!isChatPage() && phone.matches) roomStore.setSelectedRoom(null);
      else if (!isOpen()) restore();
      if (!isOpen()) leave();
    },
  );

  // Turned upright, a phone can go from both side by side to one of them.
  phone.addEventListener("change", enter);
  onUnmounted(() => phone.removeEventListener("change", enter));
}
