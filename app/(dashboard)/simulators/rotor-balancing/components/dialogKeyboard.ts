// Modal-dialog keyboard behaviour for the ported Swing dialogs:
// Tab/Shift+Tab cycle inside the dialog (the overlay already blocks
// pointer access to the background), Escape runs the dialog's
// window-close action. Enter is left to the focused control, as in
// Swing (default button / spinner commit).
import type { KeyboardEvent, RefObject } from "react";

export function dialogKeyDown(
  e: KeyboardEvent,
  dialogRef: RefObject<HTMLElement | null>,
  onEscape: () => void,
) {
  if (e.key === "Escape") {
    e.preventDefault();
    e.stopPropagation();
    onEscape();
    return;
  }
  if (e.key !== "Tab" || !dialogRef.current) return;
  const focusable = Array.from(
    dialogRef.current.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((el) => el.offsetParent !== null);
  if (focusable.length === 0) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || !dialogRef.current.contains(active))) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (active === last || !dialogRef.current.contains(active))) {
    e.preventDefault();
    first.focus();
  }
}
