import { computed, ref, watch, type Ref } from "vue";
import { getErrorReason } from "@/lib/apiClient";
import { getContacts, searchPeople } from "@/services/contacts/contactService";
import { applyRelation, useRelationUpdates } from "@/stores/relation";
import type { Person } from "@/types/user";

/**
 * The saved contacts, filtered by `search` and grouped by letter. `findPeople` looks
 * for the same text among everyone else.
 */
export function useContacts(search: Ref<string>) {
  const contacts = ref<Person[]>([]);
  const status = ref<"loading" | "ready" | "failed">("loading");

  const found = ref<Person[]>([]);
  const searchStatus = ref<"idle" | "searching" | "done" | "failed">("idle");
  const searchError = ref("");

  const term = computed(() => search.value.trim());

  const matches = computed(() => {
    const query = term.value.toLowerCase();
    return contacts.value
      .filter((person) => person.username.toLowerCase().includes(query))
      .sort((a, b) => a.username.localeCompare(b.username));
  });

  const groupedContacts = computed(() => {
    const groups: Record<string, Person[]> = {};
    for (const person of matches.value) {
      const letter = person.username.charAt(0).toUpperCase();
      (groups[letter] ??= []).push(person);
    }
    return groups;
  });

  /** What to show in place of the contacts, or null when there are some. */
  const emptyMessage = computed(() => {
    if (status.value === "loading") return "Loading contacts...";
    if (status.value === "failed") return "Contacts could not be loaded.";
    if (!contacts.value.length) return "No contacts yet.";
    if (!matches.value.length) return "No contacts found.";
    return null;
  });

  /** Found on the server, and not in the list of contacts already. */
  const otherPeople = computed(() => {
    const shown = new Set(matches.value.map((person) => person.id));
    return found.value.filter((person) => !shown.has(person.id));
  });

  const loadContacts = async (): Promise<void> => {
    if (status.value === "failed") status.value = "loading";
    try {
      contacts.value = await getContacts();
      status.value = "ready";
    } catch (error) {
      console.error(error);
      status.value = "failed";
    }
  };

  const findPeople = async (): Promise<void> => {
    const searched = term.value;
    if (!searched || searchStatus.value === "searching") return;

    searchStatus.value = "searching";
    try {
      const people = await searchPeople(searched);
      // The text was changed while this was loading.
      if (searched !== term.value) return;
      found.value = people;
      searchStatus.value = "done";
    } catch (error) {
      console.error(error);
      if (searched !== term.value) return;
      searchError.value = getErrorReason(error);
      searchStatus.value = "failed";
    }
  };

  useRelationUpdates((update) => {
    const isListed = contacts.value.some((p) => p.id === update.user_id);
    for (const person of [...contacts.value, ...found.value]) {
      if (person.id === update.user_id) applyRelation(person, update);
    }

    if (update.is_contact === false) {
      contacts.value = contacts.value.filter((p) => p.id !== update.user_id);
    } else if (update.is_contact && !isListed) {
      void loadContacts();
    }
  });

  // A result only belongs to the text it was found with.
  watch(term, () => {
    found.value = [];
    searchStatus.value = "idle";
  });

  return {
    term,
    groupedContacts,
    emptyMessage,
    loadContacts,
    otherPeople,
    searchStatus,
    searchError,
    findPeople,
  };
}
