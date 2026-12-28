import { onUnmounted, watch, type WatchSource } from "vue";

/** What is open and closes on Escape, the newest last. */
const layers: (() => void)[] = [];

window.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  // A question is above everything else, and closes by itself.
  if (document.querySelector(".p-confirmdialog")) return;
  layers.at(-1)?.();
});

/** Close something on Escape, unless something else is open on top of it. */
export function useEscape(isOpen: WatchSource<boolean>, close: () => void) {
  const remove = () => {
    const index = layers.indexOf(close);
    if (index >= 0) layers.splice(index, 1);
  };

  watch(
    isOpen,
    (open) => {
      remove();
      if (open) layers.push(close);
    },
    { immediate: true },
  );

  onUnmounted(remove);
}
