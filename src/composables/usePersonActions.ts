import { onUnmounted, ref, type Ref } from "vue";
import { useConfirm, useToast } from "primevue";
import { getErrorReason } from "@/lib/apiClient";
import {
  addContact,
  blockPerson,
  removeContact,
  unblockPerson,
} from "@/services/contacts/contactService";
import {
  applyRelation,
  useRelationStore,
  useRelationUpdates,
} from "@/stores/relation";
import type { Person } from "@/types/user";

/** Save or block `person`, and show the change once the server has made it. */
export function usePersonActions(person: Ref<Person | null | undefined>) {
  const toast = useToast();
  const confirm = useConfirm();
  const relations = useRelationStore();
  const busy = ref(false);

  useRelationUpdates((update) => {
    if (person.value?.id === update.user_id) applyRelation(person.value, update);
  });

  const change = async (
    target: Person | null | undefined,
    request: (id: string) => Promise<unknown>,
    relation: Partial<Pick<Person, "is_contact" | "is_blocked">>,
    failure: string,
  ): Promise<void> => {
    if (!target || busy.value) return;
    busy.value = true;
    try {
      await request(target.id);
      relations.publish({ user_id: target.id, ...relation });
    } catch (error) {
      console.error(error);
      toast.add({
        severity: "error",
        summary: failure,
        detail: getErrorReason(error),
        life: 5000,
      });
    } finally {
      busy.value = false;
    }
  };

  const add = () =>
    change(
      person.value,
      addContact,
      { is_contact: true },
      "Could not add to contacts.",
    );

  const remove = () =>
    change(
      person.value,
      removeContact,
      { is_contact: false },
      "Could not remove from contacts.",
    );

  const unblock = () =>
    change(
      person.value,
      unblockPerson,
      { is_blocked: false },
      "Could not unblock.",
    );

  const block = () => {
    const target = person.value;
    if (!target) return;

    confirm.require({
      header: `Block ${target.username}?`,
      message:
        "You will not be able to message or call each other. They are not told about it.",
      accept: () =>
        change(target, blockPerson, { is_blocked: true }, "Could not block."),
      defaultFocus: "reject",
      rejectProps: {
        label: "Cancel",
        severity: "secondary",
        text: true,
        class: "text-neutral-600!",
      },
      acceptProps: { label: "Block", severity: "danger" },
    });
  };

  // The question is shown outside of the component that asks it.
  onUnmounted(() => confirm.close());

  return { busy, add, remove, block, unblock };
}
