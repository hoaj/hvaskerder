/** Ældre Sagen's local branches in each city, from the association's calendar. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AARHUS from "../../cities/aarhus";
import KBH from "../../cities/kbh";
import SVENDBORG from "../../cities/svendborg";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";
const DATE = "2031-01-14";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-aeldresagen-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const URL_ = "https://www.aeldresagen.dk/aktiviteter-og-kurser/kommune/aarhus/aarhus/751516320-planted";
const row = (over: Record<string, unknown> = {}) => ({
  id: "751516320", title: "Planted talk", category: "Foredrag og møder", branch: "Aarhus", date: DATE, time: "13:30", endTime: "15:30", venue: "Arions Hus", address: "Tulipanvej 28A, Risskov", area: "aarhus",
  priceDKK: 95, free: false, priceText: "95 kr. (medlemmer 85 kr.)", soldOut: null, cancelled: false, url: URL_, ticketUrl: null, description: "A planted line.", ...over,
});

describe("aeldresagen", () => {
  test("is a source of every city, and leads the calendars", () => {
    for (const city of [KBH, AARHUS, SVENDBORG]) {
      const sources = sourcesOf(city);
      expect(sources.indexOf("aeldresagen")).toBeGreaterThanOrEqual(0);
      expect(sources.indexOf("aeldresagen")).toBeLessThan(sources.indexOf("kultunaut"));
    }
  });

  test("a walk is outdoors, whatever class it is filed under; the site's word is the kind, but for those the map has another for", () => {
    const rows = [row(), row({ id: "2", title: "Ud at gå en tur", category: "Motion", soldOut: null }), row({ id: "3", title: "Stavgang på Planted", category: "Motion" }), row({ id: "4", title: "IT-Café", category: "It" }), row({ id: "5", title: "Suppe", category: "Fællesspisning", soldOut: true }), row({ id: "6", title: "Suppe", category: "Andet" }), row({ id: "7", title: "IT-workshop: Planted", category: "It" }), row({ id: "8", date: "2031-01-15" })];
    expect(itemsOf("aeldresagen", { events: rows }, DATE).map((i) => [i.categories, i.indoor])).toEqual([[["Foredrag"], true], [["Gåtur"], false], [["Gåtur"], false], [["IT-café"], true], [["Fællesspisning"], true], [[], true], [["Workshop"], true]]);
    expect(itemsOf("aeldresagen", { events: rows }, DATE)[0]).toMatchObject({ id: "aeldresagen:751516320", priceMin: 95, priceMax: 95, free: false, venue: "Arions Hus", url: URL_, extra: { description: "A planted line.", onSale: null } });
  });

  test("fetchDay asks the city's own branches, and reads the page of each activity", async () => {
    const urls: string[] = [];
    const list = `<!DOCTYPE html><html><body><span class="js-activity-result-amount">1</span><ul class="js-activity-result-list"><li class="o-list-cards__item"><a class="o-list-card" href="${new URL(URL_).pathname}"><span class="o-list-card__label">Foredrag og m&#248;der</span><h2 class="o-list-card__heading">Planted talk</h2><ul><li class="o-list-card__tag"><p class="o-list-card__info-text">Aarhus</p></li><li class="o-list-card__tag"><p class="o-list-card__info-text">For alle</p></li><li class="o-list-card__tag"><p class="o-list-card__info-text">14.01.2031</p></li></ul></a></li></ul></body></html>`;
    const empty = `<!DOCTYPE html><html><body><span class="js-activity-result-amount">0</span><ul class="js-activity-result-list"></ul></body></html>`;
    const page = `<!DOCTYPE html><html><body><div class="page-headline"><h1>Planted talk</h1><p class="a-manchet">A planted line.</p></div><section class="activity"><div class="box-unfold"></div><div class="deals-view__details"><div class="deals-view__details__item"><h2>Lokalafdeling</h2><p>Aarhus</p><h2>Hvem</h2><p>For alle</p></div><div class="deals-view__details__item"><h2>Hvorn&#229;r</h2>14.01.2031 kl.13.30-15.30 <br /></div></div><article class="deals-view__article__content"><h2>M&#248;dested</h2><p>Arions Hus, Tulipanvej 28A, Risskov.</p><h2>Beskrivelse</h2><p>Gratis adgang.</p></article></section></body></html>`;
    const fake = (async (input: RequestInfo | URL) => {
      const path = new URL(String(input instanceof Request ? input.url : input)).pathname;
      urls.push(path);
      return new Response(path.startsWith("/aktiviteter") ? page : path.includes("/aarhus/") ? list : empty, { headers: { "content-type": "text/html" } });
    }) as unknown as typeof fetch;
    const r = await fetchDay("aeldresagen", DATE, { city: AARHUS, deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], complete: true });
    expect(urls).toEqual(["/lokalafdelinger/aarhus/aktiviteter-og-kurser", new URL(URL_).pathname]);
    expect(r.items).toMatchObject([{ title: "Planted talk", date: DATE, time: "13:30", endTime: "15:30", venue: "Arions Hus", address: "Tulipanvej 28A, Risskov", area: "aarhus", free: true, priceMin: 0, url: URL_, categories: ["Foredrag"] }]);
    expect((await fetchDay("aeldresagen", DATE, { city: SVENDBORG, deps: { fetch: fake, stateRoot, retryDelays: [] } })).items).toEqual([]);
    expect(urls.slice(2).every((u) => /^\/lokalafdelinger\/(?!aarhus)/.test(u))).toBe(true);
  }, 20_000);
});
