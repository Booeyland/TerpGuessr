import { useEffect, useRef } from "react";
export function useDialogFocus() {
  const previous = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const getDialog = () =>
      Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]')).at(
        -1,
      );
    const keys = (e: KeyboardEvent) => {
      const dialog = getDialog();
      if (!dialog) return;
      if (e.key === "Escape") {
        dialog
          .querySelector<HTMLButtonElement>('[aria-label^="Close"]')
          ?.click();
        return;
      }
      if (e.key !== "Tab") return;
      const nodes = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]),input:not([disabled]),textarea,select,a[href],[tabindex="0"]',
        ),
      ).filter((n) => n.getClientRects().length);
      const first = nodes[0],
        last = nodes.at(-1);
      if (
        e.shiftKey &&
        (document.activeElement === first ||
          !dialog.contains(document.activeElement))
      ) {
        e.preventDefault();
        last?.focus();
      } else if (
        !e.shiftKey &&
        (document.activeElement === last ||
          !dialog.contains(document.activeElement))
      ) {
        e.preventDefault();
        first?.focus();
      }
    };
    const observer = new MutationObserver(() => {
      const dialog = getDialog();
      if (dialog && !dialog.contains(document.activeElement)) {
        previous.current = document.activeElement as HTMLElement;
        dialog.querySelector<HTMLElement>("button,input,select")?.focus();
      } else if (!dialog && previous.current) {
        previous.current.focus();
        previous.current = null;
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("keydown", keys);
    return () => {
      observer.disconnect();
      document.removeEventListener("keydown", keys);
    };
  }, []);
}
