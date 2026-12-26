/** Frederiksberg Badene's Gus-gus-gus in Frederiksberg Kurbad, from the baths' own booking list on Halbooking. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { SOURCES } from "../../src/collect/types";
const DATE = "2030-12-20";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-frederiksbergbadene-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const LIST = "https://frederiksbergbadene.halbooking.dk/newlook/proc_liste.asp?type=266";
const row = (over: Record<string, unknown> = {}) => ({
  id: "98682", title: "Gus-gus-gus", date: DATE, time: "17:00", endTime: "18:05", venue: "Frederiksberg Svømmehal", address: "Helgesvej 29, 2000 Frederiksberg", area: "kbh",
  priceDKK: 195, free: false, priceText: "DKK 195,00", soldOut: null, cancelled: false, url: "https://frederiksbergbadene.frederiksberg.dk/gus-gus-gus", ticketUrl: LIST,
  description: "Kurbad (65 minutter) med 3 saunagus. Kun onlinekøb. 12 ledige pladser.", ...over,
});
const one = (over: Record<string, unknown>) => itemsOf("frederiksbergbadene", { events: [row(over)] }, DATE)[0]!;

describe("frederiksbergbadene", () => {
  test("is a source", () => expect(SOURCES).toContain("frederiksbergbadene"));

  test("a saunagus session indoors, from 16, with its price; only the asked day", () => {
    expect(itemsOf("frederiksbergbadene", { events: [row(), row({ id: "98683", date: "2030-12-21" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "frederiksbergbadene:98682", source: "frederiksbergbadene", kind: "event", title: "Gus-gus-gus", date: DATE, time: "17:00", endTime: "18:05",
        venue: "Frederiksberg Svømmehal", address: "Helgesvej 29, 2000 Frederiksberg", priceText: "DKK 195,00", priceMin: 195, priceMax: 195, free: false, ageFrom: 16,
        audience: [], categories: ["Saunagus"], indoor: true, url: "https://frederiksbergbadene.frederiksberg.dk/gus-gus-gus",
        extra: { description: "Kurbad (65 minutter) med 3 saunagus. Kun onlinekøb. 12 ledige pladser.", onSale: null },
      }),
    ]);
  });

  test("a session that has begun has no price; a sold-out one, a cancelled one", () => {
    expect(one({ priceDKK: null, free: null, priceText: null })).toMatchObject({ priceMin: null, priceMax: null, free: null, priceText: null });
    expect(one({ soldOut: true }).extra).toMatchObject({ onSale: false });
    expect(one({ cancelled: true }).extra).toMatchObject({ cancelled: true });
  });

  test("fetchDay runs the real command on the Latin-1 list and maps its rows", async () => {
    const urls: string[] = [];
    const session = (id: number, day: string) =>
      `<tr class='infinite-item' id='item${id}'><td class='liste_narrow'><table><tr><td><div class='hold'><div class='holdinfo'><span class='strong'>Gus-gus-gus - Kun onlinekøb</span><br/>${day}<br>17:00 - 18:05<br>Frederiksberg Svømmehal: FREDERIKSBERG KURBAD<br>0 ledige pladser<br><span class='strong'>DKK  195,00</span></div></div></td></tr></table></td></tr>`;
    const page = `<!DOCTYPE html><html><head><meta property="og:title" content="Kurbad (65 minutter) med 3 saunagus" /></head><body><form id="multiform"><input name="dato" id="dato" value='01-12-2030'></form>
<section id="content"><h1 class='nostyle'>Tider fra 1. december og 30 dage frem.</h1><table><tbody class='infinite-container'>${session(1, "Fre 20. dec 2030")}${session(2, "Lør 21. dec 2030")}</tbody></table></section></body></html>`;
    const fake = (async (input: RequestInfo | URL) => {
      urls.push(String(input instanceof Request ? input.url : input));
      return new Response(Buffer.from(page, "latin1"), { headers: { "content-type": "text/html; Charset=ISO-8859-1" } });
    }) as unknown as typeof fetch;
    const r = await fetchDay("frederiksbergbadene", DATE, { deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], calls: 1, complete: true });
    expect(urls).toEqual([LIST]);
    expect(r.items).toMatchObject([
      { id: "frederiksbergbadene:1", title: "Gus-gus-gus", time: "17:00", endTime: "18:05", venue: "Frederiksberg Svømmehal", priceMin: 195, extra: { onSale: false, description: "Kurbad (65 minutter) med 3 saunagus. Kun onlinekøb. 0 ledige pladser." } },
    ]);
  });

  test("a visit that reaches past the list's last day keeps the dates the list covers whole (#506)", async () => {
    const page = `<!DOCTYPE html><html><head></head><body><form id="multiform"><input name="dato" id="dato" value='01-12-2030'></form>
<section id="content"><h1 class='nostyle'>Tider fra 1. december og 30 dage frem.</h1><table><tbody class='infinite-container'><tr class='infinite-item' id='item7'><td class='liste_narrow'><table><tr><td><div class='hold'><div class='holdinfo'><span class='strong'>Gus-gus-gus</span><br/>Lør 21. dec 2030<br>17:00 - 18:05<br>Frederiksberg Svømmehal: FREDERIKSBERG KURBAD</div></div></td></tr></table></td></tr></tbody></table></section></body></html>`;
    let requests = 0;
    const fake = (async () => (requests++, new Response(Buffer.from(page, "latin1"), { headers: { "content-type": "text/html; Charset=ISO-8859-1" } }))) as unknown as typeof fetch;
    // the list's last day is 30 December
    const dates = ["2030-12-20", "2030-12-21", "2030-12-28", "2030-12-30", "2030-12-31", "2031-01-03"];
    const visit = { dates };
    const got = [];
    for (const d of dates) got.push(await fetchDay("frederiksbergbadene", d, { visit, deps: { fetch: fake, stateRoot, retryDelays: [] } }));
    expect(got.map((r) => r.complete)).toEqual([true, true, true, true, false, false]);
    expect(got.map((r) => r.errors)).toEqual(dates.map(() => []));
    expect(got.map((r) => r.items.length)).toEqual([0, 1, 0, 0, 0, 0]);
    // the whole range, then a few shorter ones: never a call a date
    expect(got.reduce((n, r) => n + r.calls, 0)).toBe(requests);
    expect(requests).toBeLessThanOrEqual(5);
  });

  test("a short call that fails ends the search: the site is not asked on", async () => {
    let requests = 0;
    const fake = (async () =>
      ++requests > 2
        ? new Response("down", { status: 503 })
        : new Response(`<!DOCTYPE html><html><body><form id="multiform"><input name="dato" id="dato" value='01-12-2030'></form><section id="content"><h1 class='nostyle'>Tider fra 1. december og 30 dage frem.</h1><table><tbody class='infinite-container'></tbody></table></section></body></html>`, { headers: { "content-type": "text/html" } })) as unknown as typeof fetch;
    const visit = { dates: ["2030-12-20", "2030-12-21", "2030-12-28", "2030-12-30", "2030-12-31"] };
    const got = [];
    for (const d of visit.dates) got.push(await fetchDay("frederiksbergbadene", d, { visit, deps: { fetch: fake, stateRoot, retryDelays: [] } }));
    expect(got.map((r) => [r.complete, r.errors.length])).toEqual([[true, 0], [false, 0], [false, 0], [false, 0], [false, 0]]);
    expect(requests).toBe(3);
  });

  test("when not even the first date is whole, one more call and no search", async () => {
    let requests = 0;
    const fake = (async () => (requests++, new Response(`<!DOCTYPE html><html><body><form id="multiform"><input name="dato" id="dato" value='01-12-2030'></form><section id="content"><h1 class='nostyle'>Tider fra 1. december og 5 dage frem.</h1><table><tbody class='infinite-container'></tbody></table></section></body></html>`, { headers: { "content-type": "text/html" } }))) as unknown as typeof fetch;
    const visit = { dates: ["2030-12-20", "2030-12-21", "2030-12-28", "2030-12-30"] };
    for (const d of visit.dates) expect((await fetchDay("frederiksbergbadene", d, { visit, deps: { fetch: fake, stateRoot, retryDelays: [] } })).complete).toBe(false);
    expect(requests).toBe(2);
  });
});

test("a site that refuses the visit's one call with HTTP 429 is not then asked date by date (#507)", async () => {
  let requests = 0;
  const fake = (async () => (requests++, new Response("slow down", { status: 429 }))) as unknown as typeof fetch;
  const visit = { dates: ["2030-12-20", "2030-12-21", "2030-12-28", "2030-12-30"] };
  const got = [];
  for (const d of visit.dates) got.push(await fetchDay("frederiksbergbadene", d, { visit, deps: { fetch: fake, stateRoot, retryDelays: [] } }));
  expect(got.map((r) => [r.date, r.ok, r.errors.map((e) => e.kind)])).toEqual(visit.dates.map((d) => [d, false, ["network"]]));
  expect(requests).toBe(1);
  expect(got.reduce((n, r) => n + r.calls, 0)).toBe(1);
});
