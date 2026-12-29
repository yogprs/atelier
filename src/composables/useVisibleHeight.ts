import { onUnmounted } from "vue";

/** Less than this is a toolbar, a keyboard takes more. */
const KEYBOARD_HEIGHT = 120;

/**
 * Makes the app as high as what is left above the keyboard. Android makes the page
 * shorter by itself, but iOS lays the keyboard over it and moves the page up instead, so
 * the name above the chat would be gone and the field below it could be covered.
 */
export function useVisibleHeight() {
  const viewport = window.visualViewport;
  if (!viewport) return;

  const root = document.documentElement;

  const isTyping = () =>
    !!document.activeElement?.matches("input, textarea, [contenteditable]");

  const update = () => {
    // Someone who zoomed in sees less of the page, without a keyboard.
    if (!isTyping() || viewport.scale > 1.01) {
      root.style.removeProperty("--visible-height");
      root.removeAttribute("data-keyboard");
      return;
    }

    root.style.setProperty("--visible-height", `${viewport.height}px`);
    root.toggleAttribute(
      "data-keyboard",
      root.clientHeight - viewport.height > KEYBOARD_HEIGHT,
    );

    // Nothing is covered on a computer, or where the page became shorter by itself.
    if (viewport.height > root.clientHeight - 1) return;
    document.activeElement?.scrollIntoView({ block: "nearest" });
    stayAtTop();
  };

  /** Everything fits above the keyboard, so the page does not have to move up. */
  const stayAtTop = () => {
    if (!root.hasAttribute("data-keyboard") || viewport.scale > 1.01) return;
    if (viewport.offsetTop > 0 || window.scrollY > 0) window.scrollTo(0, 0);
  };

  // Moving to another field closes and opens the keyboard at once.
  const updateSoon = () => requestAnimationFrame(update);

  viewport.addEventListener("resize", update);
  viewport.addEventListener("scroll", stayAtTop);
  document.addEventListener("focusout", updateSoon);

  onUnmounted(() => {
    viewport.removeEventListener("resize", update);
    viewport.removeEventListener("scroll", stayAtTop);
    document.removeEventListener("focusout", updateSoon);
  });
}
