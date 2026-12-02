/** Moves keyboard and screen-reader focus to an element that is not focusable by default (a heading). No scroll jump. */
export function focusHeading(el: HTMLElement | null): void {
  if (!el) return;
  el.tabIndex = -1;
  el.focus({ preventScroll: true });
}
