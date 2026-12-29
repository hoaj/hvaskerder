/** The weekly nights at bars in Copenhagen and Aarhus, each from its bar's own page. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PAGES } from "../../../skills/barer/cli/src/lib/pages";
import AARHUS from "../../cities/aarhus";
import KBH from "../../cities/kbh";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";
import { toEvents } from "../../src/events";
import { placed } from "../../src/places";
const DATE = "2031-01-08"; // a Wednesday
const stateRoot = mkdtempSync(join(tmpdir(), "collect-barer-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "pv-standup-2031-01-08", title: "Stand-up hos PV", category: "Comedy", date: DATE, time: "20:00", endTime: null, venue: PAGES.pv.venue, address: PAGES.pv.address, area: "aarhus",
  priceDKK: 0, free: true, priceText: "Gratis", ageFrom: null, soldOut: null, cancelled: false, url: PAGES.pv.url, ticketUrl: null, description: "A planted line.", ...over,
});

describe("barer", () => {
  test("is Copenhagen's and Aarhus's, and leads the calendars", () => {
    for (const sources of [sourcesOf(KBH), sourcesOf(AARHUS)]) {
      expect(sources).toContain("barer");
      for (const later of ["facebook", "kultunaut"] as const) expect(sources.indexOf("barer")).toBeLessThan(sources.indexOf(later));
    }
  });

  test("a row keeps its category, price and age limit; a night with no hour is left out; the run is outdoors; only the asked day", () => {
    const rows = [
      row(),
      row({ id: "2", title: "MusikBingo på To Kolde", category: "Bingo", free: null, priceDKK: null, priceText: null, ageFrom: 20 }),
      row({ id: "5", title: "Onsdags MusikBanko på Willi's", category: "Bingo", time: null }),
      row({ id: "3", title: "Smagløs Løbeklub: 5 km", category: "Løb" }),
      row({ id: "4", date: "2031-01-15" }),
    ];
    expect(itemsOf("barer", { events: rows }, DATE)).toEqual([
      expect.objectContaining({ id: "barer:pv-standup-2031-01-08", source: "barer", title: "Stand-up hos PV", date: DATE, time: "20:00", area: "aarhus", free: true, ageFrom: null, categories: ["Comedy"], indoor: true, url: PAGES.pv.url }),
      expect.objectContaining({ id: "barer:2", free: null, priceMin: null, ageFrom: 20, categories: ["Bingo"], indoor: true }),
      expect.objectContaining({ id: "barer:3", categories: ["Løb"], indoor: false }),
    ]);
  });

  test("every bar's address has a point", () => {
    const rows = (city: string) => Object.values(PAGES).filter((p) => p.city === city).map(({ venue, address }, i) => row({ id: String(i), venue, address, area: city }));
    for (const city of [KBH, AARHUS]) for (const r of placed(city, itemsOf("barer", { events: rows(city.id) }, DATE), new Map())) expect([r.venue, r.point]).toEqual([r.venue, { lat: expect.any(Number), lng: expect.any(Number) }]);
  });

  test("PV's open mic and Alberts', at the same hour round the corner, are two events; so are the bars' quizzes by the river", () => {
    const quiz = (key: "dengyldnekro" | "boulevarden", title: string) => row({ id: key, title, venue: PAGES[key].venue, address: PAGES[key].address });
    const alberts = { ...row({ id: "a", title: "Open Mic Stand-up", venue: "Alberts", address: "Store Torv 3, 8000 Aarhus C", url: "https://albertsbar.dk/stand-up/" }), point: { lat: 56.15703, lng: 10.209 } };
    const rows = [...itemsOf("barer", { events: [row(), quiz("dengyldnekro", "Pub-quiz på Den Gyldne Kro"), quiz("boulevarden", "Musikbingo på Boulevarden")] }, DATE), ...itemsOf("alberts", { events: [alberts] }, DATE)];
    expect(toEvents(placed(AARHUS, rows, new Map()), DATE, { lead: sourcesOf(AARHUS) }).map((e) => e.title).sort()).toEqual(["Musikbingo på Boulevarden", "Open Mic Stand-up", "Pub-quiz på Den Gyldne Kro", "Stand-up hos PV"]);
  });

  test("fetchDay runs the real command: a bar that is gone costs the others nothing, one that is down leaves the day incomplete", async () => {
    const answer = (status: number) =>
      (async (input: RequestInfo | URL) => {
        const url = String(input instanceof Request ? input.url : input);
        const html = (body: string, code = 200) => new Response(`<!doctype html><html><body>${body}</body></html>`, { status: code, headers: { "content-type": "text/html; charset=utf-8" } });
        if (url === PAGES.pv.url) return html("<p>Stand-up hver onsdag</p><p>Hver onsdag kl. 20:00 · gratis entré</p><p>Gør aftenen længere</p>");
        if (url.endsWith("/koncerter")) {
          return html('<div class="sqs-events-collection-list"><article class="eventlist-event"><a class="eventlist-title-link" href="/koncerter/planted">The Planteds</a><a class="eventlist-meta-export-google" href="http://x.test/?a=b&amp;dates=20310108T190000Z/20310108T210000Z">Google</a></article></div>');
        }
        return html("<p>planted</p>", status);
      }) as unknown as typeof fetch;
    for (const [status, complete] of [[404, true], [503, false]] as const) {
      const r = await fetchDay("barer", DATE, { city: AARHUS, deps: { fetch: answer(status), stateRoot, retryDelays: [] } });
      expect(r).toMatchObject({ ok: true, errors: [], calls: 1, complete });
      expect(r.items.map((i) => [i.time, i.title, i.venue, i.categories[0]])).toEqual([
        ["20:00", "Stand-up hos PV", "PV Kaffe & Cocktails", "Comedy"],
        ["20:00", "The Planteds", "Café Smagløs", "Koncert"],
      ]);
    }
  });
});
