import { defineStore } from "pinia";
import { watch } from "vue";
import type { Person } from "@/types/user";

type Relation = Pick<Person, "is_contact" | "is_blocked">;

/** Someone was saved or blocked, or that was taken back. */
export type RelationUpdate = { user_id: string } & Partial<Relation>;

export const useRelationStore = defineStore("relation", {
  state: () => ({ last: null as RelationUpdate | null }),

  actions: {
    publish(update: RelationUpdate) {
      this.last = update;
    },
  },
});

/** Call `apply` for every change, made here or on another device of the user. */
export function useRelationUpdates(apply: (update: RelationUpdate) => void) {
  const store = useRelationStore();
  watch(
    () => store.last,
    (update) => {
      if (update) apply(update);
    },
    // Two changes right after each other are both needed.
    { flush: "sync" },
  );
}

export function applyRelation(
  person: Partial<Relation>,
  { is_contact, is_blocked }: RelationUpdate,
) {
  if (is_contact !== undefined) person.is_contact = is_contact;
  if (is_blocked !== undefined) person.is_blocked = is_blocked;
}
