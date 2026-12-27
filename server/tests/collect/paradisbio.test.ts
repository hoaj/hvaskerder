/** Øst for Paradis, the cinema in Aarhus, from its page of events on paradisbio.dk. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AARHUS from "../../cities/aarhus";
import KBH from "../../cities/kbh";
import { fetchDay } from "../../src/collect/fetch-day";
import { base } from "../../src/collect/normalise";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";
import { toEvents } from "../../src/events";
const DATE = "2030-12-20";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-paradisbio-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "9001", title: "Plantet film", category: "Premiere", special: true, date: DATE, time: "19:30", endTime: null, venue: "Øst for Paradis", address: "Paradisgade 9C, 8000 Aarhus C", area: "aarhus",
  priceDKK: null, free: null, priceText: null, soldOut: null, cancelled: false, url: "https://www.paradisbio.dk/movie_details/501_date=2030-12-20/cat=5", ticketUrl: "https://www.paradisbio.dk/order_movie_ticket/9001", description: "Med et glas vin.", ...over,
});
const one = (over: Record<string, unknown>) => itemsOf("paradisbio", { events: [row(over)] }, DATE)[0]!;

describe("paradisbio", () => {
  test("is Aarhus's, and not Copenhagen's", () => {
    expect(sourcesOf(AARHUS)).toContain("paradisbio");
    expect(sourcesOf(KBH)).not.toContain("paradisbio");
  });

  test("a premiere with a glass of wine, its price unknown; not a film alone, and only the asked day", () => {
    expect(itemsOf("paradisbio", { events: [row(), row({ id: "9002", special: false }), row({ id: "9003", date: "2030-12-21" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "paradisbio:9001", source: "paradisbio", kind: "event", title: "Plantet film", date: DATE, time: "19:30", endTime: null, venue: "Øst for Paradis",
        address: "Paradisgade 9C, 8000 Aarhus C", area: "aarhus", priceText: null, priceMin: null, priceMax: null, free: null, audience: [], categories: ["Film"], indoor: true,
        url: "https://www.paradisbio.dk/movie_details/501_date=2030-12-20/cat=5", extra: { description: "Premiere: Med et glas vin.", onSale: null },
      }),
    ]);
  });

  test("a lecture, an author's talk, an album in the dark, an opera, a free film for children", () => {
    const categories = (title: string) => one({ title }).categories;
    expect([categories("TÆNKEPAUSER I PARADIS: PLANTET"), categories("Forfattertalks med en bogklub"), categories("Pitchblack Playback: Planted"), categories("OperaKino 26/27 - PLANTET")]).toEqual([["Foredrag"], ["Foredrag"], ["Albumlytning"], ["Opera"]]);
    expect(one({ title: "Gratis julefilm for børn!", category: "Gratis børnefilm", free: true, priceDKK: 0, priceText: "Gratis" })).toMatchObject({ audience: ["børn"], free: true, priceMin: 0, priceText: "Gratis", categories: ["Film"] });
    expect(one({ category: null, description: "Tag hele familien med!" })).toMatchObject({ audience: ["børn"], extra: { description: "Tag hele familien med!" } });
    expect(one({ category: "SEKSUALUNDERVISNING FOR VOKSNE" })).toMatchObject({ audience: [] });
  });

  test("sold out, cancelled", () => {
    expect(one({ soldOut: true }).extra).toMatchObject({ onSale: false });
    expect(one({ cancelled: true }).extra).toMatchObject({ cancelled: true });
  });

  test("KultuNaut's row of the same lecture or film is joined, not a second event", () => {
    const kultunaut = (id: string, title: string, time: string, genre: string) => base({ id: `kultunaut:${id}`, source: "kultunaut", title, date: DATE, time, venue: "Øst for Paradis", area: "aarhus", categories: [genre], url: `https://www.kultunaut.dk/${id}` });
    const rows = [
      ...itemsOf("paradisbio", { events: [row({ title: "TÆNKEPAUSER I PARADIS: PLANTET", time: "10:00" }), row({ id: "9002" })] }, DATE),
      kultunaut("1", "Tænkepauser i paradis: PLANTET", "10:00", "Foredrag"), kultunaut("2", "Plantet film - CIN", "19:30", "Andre Film"), kultunaut("3", "En anden film", "21:00", "Andre Film"),
    ];
    const events = toEvents(rows as any, DATE, { lead: sourcesOf(AARHUS) });
    expect(events.map((e) => [e.title, e.rows.map((r) => r.source)])).toEqual([["TÆNKEPAUSER I PARADIS: PLANTET", ["paradisbio", "kultunaut"]], ["Plantet film", ["paradisbio", "kultunaut"]]]);
  });

  test("fetchDay runs the real command on the events page and keeps the special evenings", async () => {
    const urls: string[] = [];
    const film = (id: string, date: string, label: string, text: string) =>
      `<div class="film-wrap-item"><div class="row sidebytimes"><h5>Plantet ${id}</h5><div class="row"><div class="colFilmTimes"><a href="/order_movie_ticket/${id}"><button title="${label}" class="btn-filmtime">${label} 19:30</button></a></div>
      <span class="colFilmTimes"><span class="specialeventtxtInside">${text}</span></span></div><div class="row filmtimesTopRow"><div class="col-12"><a href="/movie_details/7_date=${date}/cat=5#synopsis"><button>L&#230;s mere</button></a></div></div></div></div>`;
    const fake = (async (input: RequestInfo | URL) => {
      urls.push(String(input instanceof Request ? input.url : input));
      const films = [film("9001", DATE, "Forpremiere", "Med et glas bobler."), film("9002", DATE, "Event", "Helaftensfilm"), film("9003", "2030-12-21", "Event", "Med oplæg.")];
      return new Response(`<!doctype html><html><body><main class="container filmtainer">${films.join("")}</main></body></html>`, { headers: { "content-type": "text/html; charset=utf-8" } });
    }) as unknown as typeof fetch;
    const r = await fetchDay("paradisbio", DATE, { city: AARHUS, deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], calls: 1, complete: true });
    expect(urls).toEqual(["https://www.paradisbio.dk/cms_page_291"]);
    expect(r.items).toMatchObject([{ id: "paradisbio:9001", title: "Plantet 9001", time: "19:30", area: "aarhus", extra: { description: "Forpremiere: Med et glas bobler." } }]);
  });
});
