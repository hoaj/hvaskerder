/** A finger or the mouse held still on a button: its second action. */
const HELD = 500;
/** How far a finger may tremble and still be holding. */
const STILL = 10;

/**
 * `long` when the button is held. The click that follows as the finger is lifted is stopped on the whole page, as the
 * button has been drawn anew by then and the click may land on another.
 */
export function longPress(el: EventTarget, long: () => void, page: EventTarget = window, held = HELD): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let from = { x: 0, y: 0 };
  const stop = () => clearTimeout(timer);
  el.addEventListener("pointerdown", (e) => {
    const p = e as PointerEvent;
    stop();
    if (p.button !== 0 || !p.isPrimary) return;
    from = { x: p.clientX, y: p.clientY };
    timer = setTimeout(() => {
      swallow(page);
      long();
    }, held);
  });
  el.addEventListener("pointermove", (e) => {
    const p = e as PointerEvent;
    if (Math.hypot(p.clientX - from.x, p.clientY - from.y) > STILL) stop();
  });
  for (const type of ["pointerup", "pointercancel", "pointerleave"]) el.addEventListener(type, stop);
  el.addEventListener("contextmenu", (e) => e.preventDefault());
}

/** The pointer's next click, until the next press. A key's click (`detail` 0) goes through. */
function swallow(page: EventTarget): void {
  const done = () => {
    page.removeEventListener("click", click, true);
    page.removeEventListener("pointerdown", done, true);
  };
  const click = (e: Event) => {
    if ((e as MouseEvent).detail === 0) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    done();
  };
  page.addEventListener("click", click, true);
  page.addEventListener("pointerdown", done, true);
}
