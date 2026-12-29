import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { heldStill, longPress } from "../../web/press";

const at = (type: string, o: Record<string, unknown> = {}) => Object.assign(new Event(type, { cancelable: true }), { button: 0, isPrimary: true, clientX: 0, clientY: 0, detail: 1, ...o });
const set = () => {
  const el = new EventTarget(), page = new EventTarget();
  let long = 0, clicks = 0;
  /** A click as the page gets it: counted when nothing stopped it. */
  const click = (o?: Record<string, unknown>) => void (page.dispatchEvent(at("click", o)) && clicks++);
  longPress(el as HTMLElement, () => long++, page, 5);
  return { el, page, click, got: () => [long, clicks] };
};
const held = () => Bun.sleep(20);

test("held, it presses long, and the click that follows the finger is not one", async () => {
  const { el, page, click, got } = set();
  el.dispatchEvent(at("pointerdown"));
  await held();
  el.dispatchEvent(at("pointerup"));
  click();
  expect(got()).toEqual([1, 0]);
  // the next press is a press again
  page.dispatchEvent(at("pointerdown"));
  click();
  expect(got()).toEqual([1, 1]);
});

test("a short press, a scroll and a finger that moves are no long press", async () => {
  for (const [end, o] of [["pointerup", {}], ["pointercancel", {}], ["pointerleave", {}], ["pointermove", { clientY: 30 }]] as const) {
    const { el, page, click, got } = set();
    el.dispatchEvent(at("pointerdown"));
    el.dispatchEvent(at(end, o));
    await held();
    click();
    expect([end, ...got()]).toEqual([end, 0, 1]);
  }
});

test("a finger that trembles still presses long; the right button does not", async () => {
  const a = set();
  a.el.dispatchEvent(at("pointerdown"));
  a.el.dispatchEvent(at("pointermove", { clientX: 4 }));
  await held();
  expect(a.got()[0]).toBe(1);
  const b = set();
  b.el.dispatchEvent(at("pointerdown", { button: 2 }));
  await held();
  expect(b.got()[0]).toBe(0);
});

test("a key's click after a long press is one, and a phone's menu does not open on a held finger", async () => {
  const { el, page, click, got } = set();
  el.dispatchEvent(at("pointerdown"));
  const menu = at("contextmenu");
  el.dispatchEvent(menu);
  expect(menu.defaultPrevented).toBe(true);
  await held();
  click({ detail: 0 });
  expect(got()).toEqual([1, 1]);
});

// the page draws its chips anew while a finger is down (a load, the minute's tick): the removed one hears no release
test("a release that only the page hears ends the press", async () => {
  for (const type of ["pointerup", "pointercancel"]) {
    const { el, page, click, got } = set();
    el.dispatchEvent(at("pointerdown"));
    page.dispatchEvent(at(type));
    await held();
    click();
    expect([type, ...got()]).toEqual([type, 0, 1]);
  }
});

/** A row and the list it is in, as far as `heldStill` needs them. */
const list = () => {
  const root = new EventTarget(), page = new EventTarget();
  const marks = new Set<string>();
  const row = { classList: { add: (c: string) => void marks.add(c), remove: (c: string) => void marks.delete(c) } };
  heldStill(root, () => row, page, 5);
  const down = (o: Record<string, unknown> = {}) => root.dispatchEvent(at("pointerdown", { pointerType: "touch", ...o }));
  return { root, page, marks, down };
};

// a row lit up under a finger that scrolled the list (#597)
test("a row is marked when a finger rests on it, until it is lifted", async () => {
  const { page, marks, down } = list();
  down();
  expect(marks.has("held")).toBe(false);
  await held();
  expect(marks.has("held")).toBe(true);
  page.dispatchEvent(at("pointerup"));
  expect(marks.has("held")).toBe(false);
});

test("a finger that scrolls or moves marks no row, and takes a mark away", async () => {
  for (const [type, o] of [["pointercancel", {}], ["pointermove", { clientY: 30 }], ["scroll", {}]] as const) {
    for (const rest of [false, true]) {
      const { page, marks, down } = list();
      down();
      if (rest) await held();
      page.dispatchEvent(at(type, o));
      await held();
      expect([type, rest, marks.size]).toEqual([type, rest, 0]);
    }
  }
});

test("the mouse marks nothing of its own: it has its hover", async () => {
  const { marks, down } = list();
  down({ pointerType: "mouse" });
  await held();
  expect(marks.size).toBe(0);
});

test("no style follows a finger's touch as if it hovered", () => {
  const css = readFileSync(new URL("../../web/style.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  // each block that is only for what can hover is cut out, braces counted
  let rest = css;
  for (let at = rest.indexOf("@media (hover: hover)"); at >= 0; at = rest.indexOf("@media (hover: hover)")) {
    let i = rest.indexOf("{", at), depth = 0;
    do depth += rest[i] === "{" ? 1 : rest[i] === "}" ? -1 : 0;
    while (++i < rest.length && depth);
    rest = rest.slice(0, at) + rest.slice(i);
  }
  expect(rest.match(/[^{}\n]*:hover[^{}\n]*/g)).toBeNull();
});

test("a second finger leaves the first's mark; a tremble does too", async () => {
  const { page, marks, down } = list();
  down({ isPrimary: true });
  await held();
  down({ isPrimary: false, clientY: 200 });
  page.dispatchEvent(at("pointermove", { clientY: 4 }));
  expect(marks.has("held")).toBe(true);
});
