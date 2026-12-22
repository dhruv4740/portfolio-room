// Return focus to an opener that may still be hidden while the camera flies back.
// Gives up after two seconds, and never takes focus the visitor has moved.
export function focusWhenShown(el, tries = 20) {
  if (!el?.isConnected) return;
  const now = document.activeElement;
  if (now && now !== document.body) return;
  el.focus({ preventScroll: true });
  if (document.activeElement !== el && tries > 0) setTimeout(() => focusWhenShown(el, tries - 1), 100);
}
