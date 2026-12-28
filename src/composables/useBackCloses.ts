import { onUnmounted, type Ref } from "vue";
import { useRouter } from "vue-router";

/**
 * Going back closes a dialog that is on top of every page, instead of changing the page
 * behind it. A dialog that cannot be closed right now stays, and so does the page.
 */
export function useBackCloses(visible: Ref<boolean>) {
  const router = useRouter();

  // The router does not say whether someone went back or a link was opened. The browser
  // is at the other entry of the history already when its button was used, and stays at
  // this one for a link. The router numbers them.
  const getPosition = () => window.history.state?.position;
  let position = getPosition();
  const removeHook = router.afterEach((_to, _from, failure) => {
    if (!failure) position = getPosition();
  });

  const removeGuard = router.beforeEach(() => {
    if (getPosition() === position || !visible.value) return;
    visible.value = false;
    return false;
  });

  onUnmounted(() => {
    removeHook();
    removeGuard();
  });
}
