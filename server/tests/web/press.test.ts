import { expect, test } from "bun:test";
import { longPress } from "../../web/press";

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
