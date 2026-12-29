import { afterEach, beforeEach, expect, test } from "bun:test";
import KBH from "../../cities/kbh";
import { untimedBody, untimedEvents } from "../../src/collect/untimed";
import type { Item, Source } from "../../src/collect/types";
import { Store } from "../../src/store";
import { row } from "../events/helpers";

const DAY = "2026-12-02", AT = "2026-12-01T12:00:00Z";
let store: Store;
beforeEach(() => void (store = new Store(":memory:")));
afterEach(() => store.close());
const save = (source: Source, ...rows: Partial<Item>[]) =>
  store.saveDay(source, DAY, rows.map((r, i) => row({ id: `${source}:${i}`, source, date: DAY, title: `Planted ${source} ${i}`, url: `https://example.org/${source}/${i}`, ...r } as any)), AT, true);
const untimed = () => untimedEvents(store, "2026-12-01", false);

test("an event no source gives a time is listed under its source; a timed one is not", async () => {
  save("absalon", { time: null }, { time: "19:00" }, { time: null });
  expect(await untimed()).toEqual([{ source: "absalon", count: 2, events: [{ day: DAY, title: "Planted absalon 0", url: "https://example.org/absalon/0" }, { day: DAY, title: "Planted absalon 2", url: "https://example.org/absalon/2" }] }]);
});
test("an event the analysis has not been asked about does not count when there is an analysis", async () => {
  save("absalon", { time: null });
  expect(await untimedEvents(store, "2026-12-01", true)).toEqual([]);
});
test("an organiser's own title is not told: Billetto's and KultuNaut's rows are listed by link only", async () => {
  save("billetto", { time: null, title: "Jens Hansens aften" });
  const list = await untimed();
  expect(list[0]!.events[0]!.title).toBeNull();
  expect(untimedBody(KBH, list)).not.toContain("Hansen");
});
test("the text: nothing when none is missing, and a title can neither mention nor link", () => {
  expect(untimedBody(KBH, [])).toBeNull();
  const body = untimedBody(KBH, [{ source: "mato", count: 4, events: [{ day: DAY, title: "x` @hoaj [a](b)\n# y", url: "https://example.org/1" }] }])!;
  expect(body).toContain("- `mato`: 4 events, such as 2026-12-02 `x @hoaj [a](b) # y` <https://example.org/1>");
  expect(body).toContain("The city is kbh.");
});
