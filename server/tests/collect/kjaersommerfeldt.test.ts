/** Kjær & Sommerfeldt, a wine shop in Copenhagen and Aarhus, from its lists of tastings. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AARHUS from "../../cities/aarhus";
import KBH from "../../cities/kbh";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";
const DATE = "2031-01-10";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-kjaersommerfeldt-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const URL_ = "https://www.kjaersommerfeldt.dk/smagninger/aarhus/planted/p-901/";
const row = (over: Record<string, unknown> = {}) => ({
  id: "901", title: "Planted Champagnesmagning", date: DATE, time: "17:00", endTime: "19:00", venue: "Kjær & Sommerfeldt", address: "Skovvejen 2A, 8000 Aarhus C", area: "aarhus",
  priceDKK: 499, free: false, priceText: "499 kr.", soldOut: null, cancelled: false, url: URL_, ticketUrl: URL_, description: "A planted line.", ...over,
});

describe("kjaersommerfeldt", () => {
  test("is a source of both cities the shop has tastings in", () => {
    expect(sourcesOf(KBH)).toContain("kjaersommerfeldt");
    expect(sourcesOf(AARHUS)).toContain("kjaersommerfeldt");
  });

  test("a wine tasting with its price, indoors; only the asked day; sold out and cancelled", () => {
    const rows = [row(), row({ id: "902", date: "2031-01-11" }), row({ id: "903", soldOut: true }), row({ id: "904", cancelled: true })];
    expect(itemsOf("kjaersommerfeldt", { events: rows }, DATE)).toEqual([
      expect.objectContaining({
        id: "kjaersommerfeldt:901", source: "kjaersommerfeldt", kind: "event", title: "Planted Champagnesmagning", date: DATE, time: "17:00", endTime: "19:00", venue: "Kjær & Sommerfeldt",
        address: "Skovvejen 2A, 8000 Aarhus C", area: "aarhus", priceText: "499 kr.", priceMin: 499, priceMax: 499, free: false, categories: ["Vinsmagning"], indoor: true, url: URL_,
        extra: { description: "A planted line.", onSale: null },
      }),
      expect.objectContaining({ id: "kjaersommerfeldt:903", extra: expect.objectContaining({ onSale: false }) }),
      expect.objectContaining({ id: "kjaersommerfeldt:904", extra: expect.objectContaining({ cancelled: true }) }),
    ]);
  });

  test("fetchDay runs the real command on the city's own list and maps its rows", async () => {
    const card = (id: string, date: string, place: string) =>
      `<div class="product-card--event"><a class="product-link" href="/smagninger/x/planted/p-${id}/"><h3 class="product-link__name">Planted</h3></a>
      <div class="d-flex"><svg class="icon--map-marker-small"></svg><p class="product-event-meta__text">${place}</p></div>
      <div class="d-flex"><svg class="icon--calendar"></svg><p class="product-event-meta__text product-event-meta__text--date">${date}</p></div>
      <div class="d-flex"><svg class="icon--watch"></svg><p class="product-event-meta__text">Kl. 17:00 - 19:00</p></div>
      <div class="product-price__price">1.499</div><div class="product-basket-button__wrapper"><button>Udsolgt</button></div></div>`;
    const urls: string[] = [];
    const fake = (async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      urls.push(url);
      const place = url.includes("aarhus") ? "Kjær &amp; Sommerfeldt, Skovvejen 2A, 8000 Aarhus C" : "Kjær &amp; Sommerfeldt, Gl. Mønt 4, 1117 København K";
      return new Response(`<!doctype html><html><body><div class="grouped-category-page">${card("901", "Friday, 10 January 2031", place)}${card("902", "Saturday, 11 January 2031", place)}</div></body></html>`, { headers: { "content-type": "text/html; charset=utf-8" } });
    }) as unknown as typeof fetch;
    for (const [city, path, area] of [[AARHUS, "aarhus/c-67507", "aarhus"], [KBH, "koebenhavn/c-67508", "kbh"]] as const) {
      const r = await fetchDay("kjaersommerfeldt", DATE, { city, deps: { fetch: fake, stateRoot, retryDelays: [] } });
      expect(r).toMatchObject({ errors: [], calls: 1, complete: true });
      expect(urls.splice(0)).toEqual([`https://www.kjaersommerfeldt.dk/smagninger/${path}/`]);
      expect(r.items).toMatchObject([{ id: "kjaersommerfeldt:901", time: "17:00", endTime: "19:00", venue: "Kjær & Sommerfeldt", area, priceMin: 1499, extra: { onSale: false } }]);
    }
  });
});
