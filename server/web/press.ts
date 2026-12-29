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
  // the release is heard on the whole page too: a button drawn anew under the finger hears none
  const ends = ["pointerup", "pointercancel"];
  const stop = () => {
    clearTimeout(timer);
    for (const type of ends) page.removeEventListener(type, stop, true);
  };
  el.addEventListener("pointerdown", (e) => {
    const p = e as PointerEvent;
    stop();
    if (p.button !== 0 || !p.isPrimary) return;
    from = { x: p.clientX, y: p.clientY };
    for (const type of ends) page.addEventListener(type, stop, true);
    timer = setTimeout(() => {
      stop();
      swallow(page);
      long();
    }, held);
  });
  el.addEventListener("pointermove", (e) => {
    const p = e as PointerEvent;
    if (Math.hypot(p.clientX - from.x, p.clientY - from.y) > STILL) stop();
  });
  for (const type of [...ends, "pointerleave"]) el.addEventListener(type, stop);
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

/** How long a finger rests before the row under it is marked. */
const RESTED = 150;

/**
 * Marks the row under a resting finger with the class `held`: a browser's own marks it also as the list is scrolled.
 * A finger that moves or scrolls takes the mark away.
 */
export function heldStill(root: EventTarget, find: (target: EventTarget | null) => { classList: Pick<DOMTokenList, "add" | "remove"> } | null, page: EventTarget = window, wait = RESTED): void {
  let end = () => {};
  root.addEventListener("pointerdown", (e) => {
    const p = e as PointerEvent;
    if (!p.isPrimary) return;
    end();
    const row = p.pointerType === "mouse" ? null : find(p.target);
    if (!row) return;
    const timer = setTimeout(() => row.classList.add("held"), wait);
    const ends = ["pointerup", "pointercancel", "scroll"];
    const move = (m: Event) => {
      if (Math.hypot((m as PointerEvent).clientX - p.clientX, (m as PointerEvent).clientY - p.clientY) > STILL) end();
    };
    end = () => {
      clearTimeout(timer);
      row.classList.remove("held");
      for (const type of ends) page.removeEventListener(type, end, true);
      page.removeEventListener("pointermove", move, true);
    };
    for (const type of ends) page.addEventListener(type, end, true);
    page.addEventListener("pointermove", move, true);
  });
}
