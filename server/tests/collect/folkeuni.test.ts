/** The single lectures of Folkeuniversitetet in Aarhus and Emdrup, from fuau.dk. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AARHUS from "../../cities/aarhus";
import KBH from "../../cities/kbh";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";
const DATE = "2031-01-20";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-folkeuni-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "1", title: "Planted lecture", category: "Samfund & verden", date: DATE, time: "17:30", endTime: "19:15", venue: "Aulaen, Aarhus Universitet", address: "Nordre Ringgade 4, 8000 Aarhus", area: "aarhus",
  priceDKK: 195, free: false, priceText: "195 kr., studerende 95 kr.", soldOut: null, cancelled: false, url: "https://fuau.dk/aarhus/program/planted", ticketUrl: null, description: "A planted line.", ...over,
});

describe("folkeuni", () => {
  test("is a source of Aarhus and Copenhagen", () => {
    expect(sourcesOf(AARHUS)).toContain("folkeuni");
    expect(sourcesOf(KBH)).toContain("folkeuni");
  });

  test("a lecture with its price; only the asked day; sold out and cancelled", () => {
    expect(itemsOf("folkeuni", { events: [row(), row({ id: "2", date: "2031-01-21" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "folkeuni:1", source: "folkeuni", kind: "event", title: "Planted lecture", date: DATE, time: "17:30", endTime: "19:15", venue: "Aulaen, Aarhus Universitet", address: "Nordre Ringgade 4, 8000 Aarhus",
        area: "aarhus", priceText: "195 kr., studerende 95 kr.", priceMin: 195, priceMax: 195, free: false, categories: ["Foredrag"], indoor: true, url: "https://fuau.dk/aarhus/program/planted",
        extra: { description: "A planted line.", onSale: null },
      }),
    ]);
    const extra = (over: Record<string, unknown>) => itemsOf("folkeuni", { events: [row(over)] }, DATE)[0]!.extra;
    expect([extra({ soldOut: true }), extra({ cancelled: true })]).toMatchObject([{ onSale: false }, { cancelled: true }]);
  });

  test("a walk is outdoors; a tour, a concert and a film are no lectures", () => {
    const kind = (title: string) => itemsOf("folkeuni", { events: [row({ title })] }, DATE).map((i) => [i.categories[0], i.indoor])[0];
    expect(kind("Byvandring: Planted")).toEqual(["Byvandring", false]);
    expect(kind("Planted Museum – en omvisning")).toEqual(["Omvisning", true]);
    expect(kind("Nordiske toner – koncert med Planted")).toEqual(["Koncert", true]);
    expect(kind("LUX-Film: Planted")).toEqual(["Film", true]);
  });

  test("fetchDay runs the real command for the city and maps its rows", async () => {
    const asked: string[] = [];
    const product = (id: number, over: Record<string, unknown> = {}) => ({
      id, name: "Planted lecture", urlName: `samfund-og-verden/planted-${id}`, areaUrlName: "emdrup", categoryName: "Samfund & verden", teaser: "Forelæsning", description: null, events: 1,
      startDate: `${DATE}T17:15:00`, endDate: `${DATE}T19:00:00`, locationSummary: "København NV", cancelled: false, admissionClosed: false, buttonLink: null, ...over,
    });
    const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input instanceof Request ? input.url : input));
      asked.push(url.pathname);
      if (url.pathname === "/api/shop/products") {
        expect(JSON.parse(String(init?.body))).toMatchObject({ areaId: 2, oneTimeEvent: 1 });
        return Response.json({ totalItems: 3, totalPages: 1, items: [product(1), product(2, { locationSummary: "Streames live på Teams." }), product(3, { startDate: "2031-01-21T17:15:00", endDate: "2031-01-21T19:00:00" })] });
      }
      return Response.json({
        description: "<p>A planted line.</p>", note: null, priceSummary: null, prices: [{ type: "Normal", description: "Standard", value: "195,00 kr." }],
        courses: [{ available: 0, events: [{ location: { name: "AU, Campus Emdrup, Bygning B, lokale B153", address: "Tuborgvej 164", postalCode: 2400, city: "København NV" } }] }],
      });
    }) as unknown as typeof fetch;
    const r = await fetchDay("folkeuni", DATE, { city: KBH, deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(asked).toEqual(["/api/shop/products", "/api/shop/product/1/1"]);
    expect(r).toMatchObject({ errors: [], complete: true });
    expect(r.items).toMatchObject([
      { id: "folkeuni:1", time: "17:15", venue: "Campus Emdrup, Bygning B, lokale B153", address: "Tuborgvej 164, 2400 København NV", area: "kbh", priceMin: 195, categories: ["Foredrag"], extra: { onSale: false } },
    ]);
  });
});
