/** Øst for Paradis, the cinema in Aarhus, from its page of events on paradisbio.dk, and Park Bio in Copenhagen, from its programme on parkbio.dk. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AARHUS from "../../cities/aarhus";
import KBH from "../../cities/kbh";
import { fetchDay } from "../../src/collect/fetch-day";
import { base } from "../../src/collect/normalise";
import { itemsOf } from "../../src/collect/sources";
import { sourceNames } from "../../src/collect/sources/names";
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
  test("is a source of both cities, with the name of each one's cinema", () => {
    for (const city of [AARHUS, KBH]) {
      const sources = sourcesOf(city);
      expect(sources).toContain("paradisbio");
      for (const later of ["facebook", "kultunaut", "polomaps"] as const) expect(sources.indexOf("paradisbio")).toBeLessThan(sources.indexOf(later));
    }
    expect(sourceNames().paradisbio).toEqual({ kbh: "Park Bio", aarhus: "Øst for Paradis" });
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

const park = (over: Record<string, unknown> = {}) => row({
  id: "6001", category: null, group: null, special: false, venue: "Park Bio", address: "Østerbrogade 79, 2100 København Ø", area: "kbh",
  url: "https://www.parkbio.dk/movie_details/601_date=all_dage", ticketUrl: "https://www.parkbio.dk/order_movie_ticket/6001", description: null, ...over,
});

describe("paradisbio in Copenhagen: Park Bio", () => {
  const items = (...rows: Record<string, unknown>[]) => itemsOf("paradisbio", { events: rows }, DATE);

  test("every showing is a film, the word on the button leads the description", () => {
    expect(items(park(), park({ id: "6002", category: "Forpremiere", description: "Glæd dig." }), park({ id: "6003", category: "Special screening" }), park({ id: "6004", date: "2030-12-21" }))).toEqual([
      expect.objectContaining({
        id: "paradisbio:6001", title: "Plantet film", date: DATE, time: "19:30", venue: "Park Bio", address: "Østerbrogade 79, 2100 København Ø", area: "kbh", priceMin: null, free: null, audience: [], categories: ["Film"], indoor: true,
        url: "https://www.parkbio.dk/movie_details/601_date=all_dage", extra: { onSale: null },
      }),
      expect.objectContaining({ id: "paradisbio:6002", extra: { description: "Forpremiere: Glæd dig.", onSale: null } }),
      expect.objectContaining({ id: "paradisbio:6003", extra: { description: "Special screening", onSale: null } }),
    ]);
  });

  test("a children's film by the cinema's own filter, a price it names", () => {
    const [film, small, other] = items(park({ group: "Børnefilm", priceDKK: 40, priceText: "Kun 40 kr." }), park({ id: "2", group: "Børnebiffen (3-6 år)" }), park({ id: "3" }));
    expect(film).toMatchObject({ audience: ["børn"], priceMin: 40, priceMax: 40, priceText: "Kun 40 kr.", free: null });
    expect(small).toMatchObject({ audience: ["børn"], ageFrom: null });
    expect(other).toMatchObject({ audience: [] });
  });

  test("KultuNaut's row of the same showing is joined; Instagram's picks from the cinema's account are left to its own programme", () => {
    const rows = [
      ...items(park({ title: "Plantet: The Tour", time: "19:45" })),
      base({ id: "kultunaut:1", source: "kultunaut", title: "Plantet - The Tour", date: DATE, time: "19:45", venue: "Park Bio", address: "Østerbrogade 79", area: "kbh", categories: ["Andre Film"], url: "https://www.kultunaut.dk/1" }),
    ];
    expect(toEvents(rows as any, DATE, { lead: sourcesOf(KBH) }).map((e) => [e.title, e.rows.map((r) => r.source)])).toEqual([["Plantet: The Tour", ["paradisbio", "kultunaut"]]]);
    const polomaps = { id: "1", title: "Plantet film", date: DATE, time: "16:00", venue: "Park Bio", url: "https://www.instagram.com/p/planted/", categories: ["film"] };
    expect(itemsOf("polomaps", { events: [{ ...polomaps, account: "parkbio2100" }, { ...polomaps, id: "2", account: "plantedbar" }] }, DATE).map((i) => i.id)).toEqual(["polomaps:2"]);
  });

  test("fetchDay runs the real command on the day's page", async () => {
    const urls: string[] = [];
    const film = (id: string, group: number) => `<div class="film-wrap-item"><div class="row sidebytimes"><h5>Plantet ${id}</h5><a href="/movie_details/601_date=all_dage"></a><div class="row filmtimesTopRow"><div class="col-12"><a href="/order_movie_ticket/${id}"><button class="btn-filmtime category_id_${group}">16:00</button></a></div></div></div></div>`;
    const fake = (async (input: RequestInfo | URL) => {
      urls.push(String(input instanceof Request ? input.url : input));
      return new Response(`<!doctype html><html><body><input id="currentDateControl" value="${DATE}"><div id="dateSelectList"><div data-is-all-days="false" data-is-date="${DATE}"></div></div><main class="container filmtainer">${film("6001", 12)}${film("6002", 24)}
        <div id="filmCategoriesColors"><div class="colorbox-filter-item-cat" data-category-id="12"><span>B&#248;rnefilm</span></div><div class="colorbox-filter-item-cat" data-category-id="24"><span>Skolevisning</span></div></div></main></body></html>`, { headers: { "content-type": "text/html; charset=utf-8" } });
    }) as unknown as typeof fetch;
    const r = await fetchDay("paradisbio", DATE, { city: KBH, deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], calls: 1, complete: true });
    expect(urls).toEqual([`https://www.parkbio.dk/next_day_programme_date/${DATE}`]);
    expect(r.items).toMatchObject([{ id: "paradisbio:6001", title: "Plantet 6001", time: "16:00", area: "kbh", audience: ["børn"], categories: ["Film"] }]);
  });
});
