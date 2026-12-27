/** Dance in Aarhus, from the calendar its dance societies share, danseparaplyen.dk. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AARHUS from "../../cities/aarhus";
import KBH from "../../cities/kbh";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";
const DATE = "2030-12-16";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-danseparaplyen-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "901_0", title: "Monday Practice", date: DATE, time: "19:30", endTime: "21:30", venue: "Folkestedet", address: "Carl Blochs Gade 28, 8000 Aarhus C", area: "aarhus", organiser: "Planted Hoppers",
  priceDKK: 0, free: true, priceText: "This event is FREE.", ageFrom: null, soldOut: null, cancelled: false, url: "https://danseparaplyen.dk/events/planted/", facebookUrl: "https://www.facebook.com/events/700/", ticketUrl: null, description: "A planted line.", ...over,
});
const one = (over: Record<string, unknown>) => itemsOf("danseparaplyen", { events: [row(over)] }, DATE)[0]!;

describe("danseparaplyen", () => {
  test("is Aarhus's, and not Copenhagen's", () => {
    expect(sourcesOf(AARHUS)).toContain("danseparaplyen");
    expect(sourcesOf(KBH)).not.toContain("danseparaplyen");
  });

  test("a free practice evening in Aarhus; only the asked day", () => {
    expect(itemsOf("danseparaplyen", { events: [row(), row({ id: "902_0", date: "2030-12-23" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "danseparaplyen:901_0", source: "danseparaplyen", kind: "event", title: "Monday Practice", date: DATE, time: "19:30", endTime: "21:30", venue: "Folkestedet", address: "Carl Blochs Gade 28, 8000 Aarhus C",
        area: "aarhus", priceText: "This event is FREE.", priceMin: 0, priceMax: 0, free: true, categories: ["Social dans"], indoor: true, url: "https://danseparaplyen.dk/events/planted/", extra: { description: "A planted line.", onSale: null },
      }),
    ]);
  });

  test("categories from the title's own words; outdoors; the age; sold out; cancelled", () => {
    const categories = (title: string) => one({ title }).categories;
    expect(["Balkan Rytmer-workshop", "NYTÅRSBAL ✨ Planted", "Mini Blues Festival", "Planted Retroparty!", "Planted Language Exchange", "Intro-aften for nye dansere"].map(categories)).toEqual([
      ["Folkedans", "Danseworkshop"], ["Bal"], ["Festival"], ["Fest"], ["Sprogcafé"], [],
    ]);
    expect(one({ description: "Vi danser udendørs." }).indoor).toBeNull();
    expect(one({ ageFrom: 18 }).ageFrom).toBe(18);
    expect(one({ soldOut: true }).extra).toMatchObject({ onSale: false });
    expect(one({ cancelled: true }).extra).toMatchObject({ cancelled: true });
  });

  test("fetchDay runs the real command: the page's token, then the calendar's answer", async () => {
    const event = (id: number, start: string, name: string) => ({
      _ID: `${id}_0`, unix_start: Date.parse(start) / 1000, unix_end: Date.parse(start) / 1000 + 7200,
      event_pmv: { _status: ["scheduled"], evcal_location_name: [name], evcal_location: [name], evcal_organizer: ["Planted"], ife_facebook_event_id: ["700"], ife_event_link: ["https://www.facebook.com/events/700/"] },
    });
    const card = (id: number) =>
      `<div id="event_${id}_0" class="eventon_list_event" data-event_id="${id}"><a itemprop="url" href="https://danseparaplyen.dk/events/planted-${id}/"></a><span class="evcal_event_title">Planted Bal ${id}</span><div class="eventon_desc_in"><p>Pris: 60 kr.</p></div></div>`;
    const events = [event(901, `${DATE}T19:30+01:00`, "Folkestedet"), event(902, "2030-12-17T19:30+01:00", "Folkestedet"), event(903, `${DATE}T19:30+01:00`, "Islands Brygge 18, 2300 Copenhagen, Denmark")];
    const asked: string[] = [];
    const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
      asked.push(`${init?.method ?? "GET"} ${String(input instanceof Request ? input.url : input)}`);
      return init?.method === "POST"
        ? Response.json({ cals: { calendar: { json: events, html: [901, 902, 903].map(card).join("") } } })
        : new Response(`<!doctype html><html><body><script>var evo_general_params = {"n":"planted"};</script></body></html>`, { headers: { "content-type": "text/html; charset=UTF-8" } });
    }) as unknown as typeof fetch;
    const r = await fetchDay("danseparaplyen", DATE, { city: AARHUS, deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], complete: true });
    expect(asked).toEqual(["GET https://danseparaplyen.dk/kalender/", "POST https://danseparaplyen.dk/?evo-ajax=eventon_init_load"]);
    expect(r.items).toMatchObject([{ id: "danseparaplyen:901_0", title: "Planted Bal 901", time: "19:30", endTime: "21:30", venue: "Folkestedet", area: "aarhus", priceMin: 60, free: false, categories: ["Bal"] }]);
  });
});
