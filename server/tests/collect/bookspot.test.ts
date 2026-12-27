/** Public sessions at Havgus and at Surf Agency in Aarhus, from their calendars at BookSpot. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { timing } from "../../../skills/bookspot/cli/src/lib/events";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { SOURCES } from "../../src/collect/types";
const DATE = "2030-12-20";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-bookspot-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
timing.pauseMs = 0;
const row = (over: Record<string, unknown> = {}) => ({
  id: "surfagency-1-2030-12-20T17:00", title: "Saunagus med Planted", date: DATE, time: "17:00", endTime: "18:15", venue: "Surf Agency", address: "Fiskerivej 2F, 8000 Aarhus C", area: "aarhus",
  priceDKK: 160, free: false, priceText: "160 kr.", soldOut: null, cancelled: false, url: "https://surfagency.dk/saunagus-i-aarhus/", ticketUrl: "https://app.bookspot.io/widget/v3?widgetId=planted", description: null, ...over,
});

describe("bookspot", () => {
  test("is a source", () => expect(SOURCES).toContain("bookspot"));

  test("a saunagus with its price, indoors, also one by its text alone; a run with sauna, a course; only the asked day; sold out", () => {
    const rows = [
      row(),
      row({ id: "2", date: "2030-12-21" }),
      row({ id: "3", title: "Fuldmåneceremoni", description: "Tre gus-runder med klangskåle" }),
      row({ id: "4", title: "Social Run × Social Sauna", soldOut: true }),
      row({ id: "5", title: "Saunagus Mester Kursus" }),
    ];
    expect(itemsOf("bookspot", { events: rows }, DATE)).toEqual([
      expect.objectContaining({
        id: "bookspot:surfagency-1-2030-12-20T17:00", source: "bookspot", title: "Saunagus med Planted", date: DATE, time: "17:00", endTime: "18:15", venue: "Surf Agency",
        address: "Fiskerivej 2F, 8000 Aarhus C", area: "aarhus", priceText: "160 kr.", priceMin: 160, priceMax: 160, free: false, categories: ["Saunagus"], indoor: true,
        url: "https://surfagency.dk/saunagus-i-aarhus/", extra: { onSale: null },
      }),
      expect.objectContaining({ id: "bookspot:3", categories: ["Saunagus"] }),
      expect.objectContaining({ id: "bookspot:4", categories: ["Løb", "Sauna"], indoor: false, extra: { onSale: false } }),
      expect.objectContaining({ id: "bookspot:5", categories: ["Kursus"] }),
    ]);
  });

  test("fetchDay runs the real command and maps its rows", async () => {
    const api = "https://api.bookspot.io/api/guest/v3";
    const asked: string[] = [];
    const product = { id: 1, name: "gus", displayName: { da: "2-timers Saunagus" }, description: null, prices: [{ price: 250 }], durations: [{ id: 9, lengthInSeconds: 7200 }], minimumQuantityPerStartTime: 1 };
    const fake = (async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      asked.push(url);
      if (url.includes("/widgets/")) return Response.json({ data: { key: "planted" } });
      if (url.includes("/available-products?")) return Response.json([product]);
      if (url.endsWith("/calendar")) return Response.json({ data: { [DATE]: { products: [1] } } });
      return Response.json({ data: { products: [{ rentalProductId: 1, availabilities: [{ startDateTime: `${DATE}T18:00:00+01:00`, durations: [{ durationId: 9, availability: 12 }] }] }], soldOutStartTimes: [] } });
    }) as unknown as typeof fetch;
    const r = await fetchDay("bookspot", DATE, { deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(asked).toEqual([`${api}/widgets/383ed9a3-d24e-4ed2-8b95-ccc647a4f961`, `${api}/available-products/calendar`, `${api}/available-products?key=planted&addon=0`, `${api}/available-products/calendar/${DATE}`]);
    expect(r).toMatchObject({ errors: [], complete: true });
    expect(r.items).toMatchObject([{ id: `bookspot:havgus-1-${DATE}T18:00`, title: "2-timers Saunagus", time: "18:00", endTime: "20:00", venue: "Havgus", area: "kbh", priceMin: 250, categories: ["Saunagus"] }]);
  });
});
