/** Roberta's Society, a hostel with a stage in Aarhus, from robertassociety.dk. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AARHUS from "../../cities/aarhus";
import KBH from "../../cities/kbh";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";
import { placed } from "../../src/places";
import { areaOf } from "../../src/places/areas";
const DATE = "2030-12-17";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-robertas-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "901-2030-12-17", title: "Quiz-aften på Roberta’s", date: DATE, time: "20:00", endTime: "22:00", venue: "Roberta's Society", address: "Møllegade 3A, 8000 Aarhus C", area: "aarhus",
  priceDKK: 0, free: true, priceText: "Gratis", soldOut: null, cancelled: false, url: "https://robertassociety.dk/events/quiz/?startdate=2030-12-17", ticketUrl: null, description: "A planted line.", ...over,
});
const one = (over: Record<string, unknown>) => itemsOf("robertas", { events: [row(over)] }, DATE)[0]!;

describe("robertas", () => {
  test("is Aarhus's, and not Copenhagen's", () => {
    expect(sourcesOf(AARHUS)).toContain("robertas");
    expect(sourcesOf(KBH)).not.toContain("robertas");
  });

  test("a free quiz in Aarhus; only the asked day", () => {
    expect(itemsOf("robertas", { events: [row(), row({ id: "901-2030-12-24", date: "2030-12-24" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "robertas:901-2030-12-17", source: "robertas", kind: "event", title: "Quiz-aften på Roberta’s", date: DATE, time: "20:00", endTime: "22:00", venue: "Roberta's Society",
        address: "Møllegade 3A, 8000 Aarhus C", area: "aarhus", priceText: "Gratis", priceMin: 0, priceMax: 0, free: true, categories: ["Quiz"], indoor: true,
        url: "https://robertassociety.dk/events/quiz/?startdate=2030-12-17", extra: { description: "A planted line.", onSale: null },
      }),
    ]);
  });

  test("categories from the title's own words; sold out; cancelled", () => {
    const categories = (title: string) => one({ title }).categories;
    expect([categories("Karaoke på Roberta’s!"), categories("OPEN MIC PÅ ROBERTA’S!!"), categories("Fredags Beats"), categories("Planted Jazzkoncert"), categories("Croquis & Vin"), categories("Fælles Nytår")]).toEqual([["Karaoke"], ["Comedy"], ["DJ"], ["Koncert"], ["Workshop"], []]);
    expect(one({ soldOut: true }).extra).toMatchObject({ onSale: false });
    expect(one({ cancelled: true }).extra).toMatchObject({ cancelled: true });
  });

  test("fetchDay runs the real command on the calendar and its texts, and the house is on Aarhus's map", async () => {
    const asked: string[] = [];
    const entry = (id: string, title: string, start: string, end: string) => ({ id, title, start: `${DATE}T${start}`, end: `${DATE}T${end}`, link: "https://robertassociety.dk/events/planted/" });
    const post = (id: number, text: string, days: string[]) => ({ id, acf: { event_description: text, event_recurring_event_days: days, booking_link: "" } });
    const fake = (async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      asked.push(url.split("?")[0]!);
      return url.includes("admin-ajax")
        ? Response.json({ success: true, data: { events: [entry(`900|${DATE}`, "Morgenbord", "07:00", "10:00"), entry(`901|${DATE}`, "Quiz-aften p&#229; Roberta&#8217;s", "20:00", "22:00")] } })
        : Response.json([post(900, "Hver dag", ["0", "1", "2", "3", "4", "5", "6"]), post(901, "Det er gratis at deltage.", ["2"])]);
    }) as unknown as typeof fetch;
    const r = await fetchDay("robertas", DATE, { city: AARHUS, deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], calls: 1, complete: true });
    expect(asked).toEqual(["https://robertassociety.dk/wp-admin/admin-ajax.php", "https://robertassociety.dk/wp-json/wp/v2/event"]);
    expect(r.items).toMatchObject([{ id: `robertas:901-${DATE}`, title: "Quiz-aften på Roberta’s", time: "20:00", free: true, area: "aarhus" }]);
    expect(placed(AARHUS, r.items as any, new Map()).map((i) => areaOf(AARHUS, i.point!))).toEqual(["aarhus"]);
  });
});
