/** The free tours and the talks of Davids Samling, from the calendar on davidmus.dk. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import KBH from "../../cities/kbh";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";
import { placed } from "../../src/places";
import { areaOf } from "../../src/places/areas";
const DATE = "2031-01-08"; // a Wednesday
const stateRoot = mkdtempSync(join(tmpdir(), "collect-davidssamling-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "7-2031-01-08-1800", title: "Planted tour", type: "Gratis Omvisninger", date: DATE, time: "18:00", endTime: null, venue: "Davids Samling", address: "Kronprinsessegade 30-32, 1306 København K", area: "kbh",
  priceDKK: 0, free: true, priceText: "Gratis", soldOut: null, cancelled: false, url: "https://www.davidmus.dk/gratis-omvisninger/planted", ticketUrl: null, description: "A planted line.", ...over,
});
const one = (over: Record<string, unknown>) => itemsOf("davidssamling", { events: [row(over)] }, DATE)[0]!;
/** The point the city's table has for the row's house. */
const pointOf = (over: Record<string, unknown>) => placed(KBH, [one(over)] as any, new Map())[0]!.point;
const html = (body: string) => new Response(`<!doctype html><html><body>${body}</body></html>`, { headers: { "content-type": "text/html" } });

describe("davidssamling", () => {
  test("is Copenhagen's, and leads the calendars", () => {
    const sources = sourcesOf(KBH);
    expect(sources).toContain("davidssamling");
    for (const later of ["facebook", "kultunaut"] as const) expect(sources.indexOf("davidssamling")).toBeLessThan(sources.indexOf(later));
  });

  test("a free tour, on the map; only the asked day", () => {
    expect(itemsOf("davidssamling", { events: [row(), row({ id: "2", date: "2031-01-11" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "davidssamling:7-2031-01-08-1800", source: "davidssamling", kind: "event", title: "Planted tour", date: DATE, time: "18:00", endTime: null, venue: "Davids Samling", address: "Kronprinsessegade 30-32, 1306 København K", area: "kbh",
        priceText: "Gratis", priceMin: 0, priceMax: 0, free: true, categories: ["Omvisning"], indoor: true, extra: { description: "A planted line.", onSale: null },
      }),
    ]);
    expect(areaOf(KBH, pointOf({})!)).toBe("1");
  });

  test("Davids Bazar: a talk, a film or a concert, with no price", () => {
    const bazar = (title: string) => one({ title, type: "Davids Bazar", priceDKK: null, free: null, priceText: null });
    expect(bazar("Planted")).toMatchObject({ categories: ["Foredrag"], free: null, priceText: null, priceMin: null });
    expect([bazar("Planted filmvisning og koncert").categories, bazar("Planted koncert").categories]).toEqual([["Film"], ["Koncert"]]);
  });

  test("fetchDay runs the real command on the calendar's data and the booking system's times", async () => {
    // Nuxt's flat list: each value in an object or a list is the place of the value itself
    const data = [
      ["ShallowReactive", 1], { data: 2, state: 17 }, ["ShallowReactive", 3], { "page:/kalender:da-dk": 4, $planted: 5 }, "Kalender", { "2031-01-08T00:00:00": 6 }, { calendarEvents: 7 }, [8],
      { id: 9, name: 10, formattedDateTime: 11, description: 12, collection: 13, url: 14, requestFreeTourUrl: 15 }, 7, "Planted tour", "2031-01-08T18:00:00", "<p>Text</p>", "Gratis Omvisninger", "/gratis-omvisninger/planted", "https://davidmus.example/experience/aa", null,
      { companyName: 18, streetName: 19, streetNumber: 20, zipPostalCode: 21, city: 22 }, "Davids Samling", "Kronprinsessegade", "30-32", "1306", "København K",
    ];
    const asked: string[] = [];
    const fake = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input instanceof Request ? input.url : input));
      asked.push(url.host + url.pathname);
      if (url.pathname !== "/kalender") return Response.json({ items: [{ date: DATE, times: [{ id: "aa", name: "Planted tour", time: "18:00", endTime: "19:00", availableSeats: { total: 0 }, displayPrice: 0 }] }] });
      return html(`<script id="__NUXT_DATA__" type="application/json">${JSON.stringify(data)}</script>`);
    }) as unknown as typeof fetch;
    const r = await fetchDay("davidssamling", DATE, { city: KBH, deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], complete: true });
    expect(asked).toEqual(["www.davidmus.dk/kalender", "bfui7akuui.execute-api.eu-west-1.amazonaws.com/companies/c4149a85003a4785884a2b8afa665b60/upcoming"]);
    expect(r.items).toMatchObject([{ id: "davidssamling:7-2031-01-08-1800", time: "18:00", endTime: "19:00", free: true, address: "Kronprinsessegade 30-32, 1306 København K", extra: { onSale: false } }]);
  });
});
