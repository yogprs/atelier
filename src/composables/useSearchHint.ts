import { ref } from "vue";

/** The same width as `max-sm` in the styles. */
const narrow = window.matchMedia("(width < 40rem)");

const getHint = () =>
  narrow.matches
    ? "Name, username or email"
    : "Search a contact, or a full username or email";

const hint = ref(getHint());
narrow.addEventListener("change", () => (hint.value = getHint()));

/** What to type to find someone, in as many words as fit in the field. */
export const useSearchHint = () => hint;
