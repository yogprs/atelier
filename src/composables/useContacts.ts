import { computed, ref } from "vue";
import apiClient from "@/lib/apiClient";
import { useAuthStore } from "@/stores/auth";
import type { ApiResponse } from "@/types/general";
import type { User } from "@/types/user";

/** The people the current user can chat with, searchable and grouped by letter. */
export function useContacts() {
  const auth = useAuthStore();

  const search = ref("");
  const users = ref<User[]>([]);
  const status = ref<"loading" | "ready" | "failed">("loading");

  // The API lists every user, and a chat with yourself is refused.
  const contacts = computed(() =>
    users.value.filter((user) => user.id !== auth.user?.user_id),
  );

  const groupedContacts = computed(() => {
    const query = search.value.trim().toLowerCase();
    const groups: Record<string, User[]> = {};

    contacts.value
      .filter(
        (user) =>
          user.username.toLowerCase().includes(query) ||
          user.email.toLowerCase().includes(query),
      )
      .sort((a, b) => a.username.localeCompare(b.username))
      .forEach((user) => {
        const letter = user.username.charAt(0).toUpperCase();
        (groups[letter] ??= []).push(user);
      });

    return groups;
  });

  /** What to show in place of the list, or null when there is a list. */
  const emptyMessage = computed(() => {
    if (status.value === "loading") return "Loading contacts...";
    if (status.value === "failed") return "Contacts could not be loaded.";
    if (!contacts.value.length) return "No contacts yet.";
    if (!Object.keys(groupedContacts.value).length) return "No contacts found.";
    return null;
  });

  const loadContacts = async (): Promise<void> => {
    status.value = "loading";
    try {
      const response = await apiClient.get<ApiResponse<User[]>>("/users/");

      users.value = response.data ?? [];
      status.value = "ready";
    } catch (error) {
      console.error(error);
      status.value = "failed";
    }
  };

  return { search, contacts, groupedContacts, emptyMessage, loadContacts };
}
