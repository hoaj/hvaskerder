/** Smag Først, a wine shop in Aarhus, from the tastings among its products. Values are planted. */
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
const stateRoot = mkdtempSync(join(tmpdir(), "collect-smagfoerst-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const URL_ = "https://smagfoerst.dk/planted-d-10-januar-2031/";
const row = (over: Record<string, unknown> = {}) => ({
  id: "901", title: "Planted Portvinsmagning", date: DATE, time: "19:00", endTime: "21:00", venue: "Smag Først", address: "Jægergårdsgade 32, 8000 Aarhus C", area: "aarhus",
  priceDKK: 339, free: false, priceText: "339 kr.", soldOut: null, cancelled: false, url: URL_, ticketUrl: URL_, description: "A planted line.", ...over,
});

describe("smagfoerst", () => {
  test("is Aarhus's, and not Copenhagen's", () => {
    expect(sourcesOf(AARHUS)).toContain("smagfoerst");
    expect(sourcesOf(KBH)).not.toContain("smagfoerst" as never);
  });

  test("a tasting with its price, indoors; only the asked day; sold out and cancelled", () => {
    const rows = [row(), row({ id: "902", date: "2031-01-11" }), row({ id: "903", soldOut: true }), row({ id: "904", cancelled: true })];
    expect(itemsOf("smagfoerst", { events: rows }, DATE)).toEqual([
      expect.objectContaining({
        id: "smagfoerst:901", source: "smagfoerst", kind: "event", title: "Planted Portvinsmagning", date: DATE, time: "19:00", endTime: "21:00", venue: "Smag Først",
        address: "Jægergårdsgade 32, 8000 Aarhus C", area: "aarhus", priceText: "339 kr.", priceMin: 339, priceMax: 339, free: false, categories: ["Smagning"], indoor: true, url: URL_,
        extra: { description: "A planted line.", onSale: null },
      }),
      expect.objectContaining({ id: "smagfoerst:903", extra: expect.objectContaining({ onSale: false }) }),
      expect.objectContaining({ id: "smagfoerst:904", extra: expect.objectContaining({ cancelled: true }) }),
    ]);
  });

  test("fetchDay runs the real command: one search of the shop's products for the year", async () => {
    const product = (id: number, name: string) => ({
      id, name, permalink: URL_, description: "<p>TID: Fredag d. 10. januar 2031, kl. 19.00 til ca. 21.00<br>\nSTED: Butikken på Jægergårdsgade 32, 8000 Aarhus C</p>\n<p>A planted line.</p>",
      prices: { price: "33900", currency_minor_unit: 2 }, is_in_stock: false, categories: [{ slug: "planlagte-smagninger-aarhus" }],
    });
    const urls: string[] = [];
    const fake = (async (input: RequestInfo | URL) => {
      urls.push(String(input instanceof Request ? input.url : input));
      return Response.json([product(902, "Planted d. 11. januar 2031"), product(901, "Rom &amp; Portvin d. 10. januar 2031")]);
    }) as unknown as typeof fetch;
    const r = await fetchDay("smagfoerst", DATE, { city: AARHUS, deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], calls: 1, complete: true });
    expect(urls).toEqual(["https://smagfoerst.dk/wp-json/wc/store/v1/products?search=2031&per_page=100&page=1"]);
    expect(r.items).toMatchObject([{ id: "smagfoerst:901", title: "Rom & Portvin", time: "19:00", endTime: "21:00", venue: "Smag Først", area: "aarhus", priceMin: 339, extra: { onSale: false } }]);
  });
});
