/** Alberts, a cellar bar with stand-up in Aarhus, from albertsbar.dk. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AARHUS from "../../cities/aarhus";
import KBH from "../../cities/kbh";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";
import { areaOf } from "../../src/places/areas";
const DATE = "2030-12-17";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-alberts-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "2030-12-17-2000", title: "Open Mic Stand-up", date: DATE, time: "20:00", endTime: "22:00", venue: "Alberts", address: "Store Torv 3, 8000 Aarhus C", area: "aarhus", point: { lat: 56.15703, lng: 10.209 },
  priceDKK: 0, free: true, priceText: "Gratis entré", soldOut: null, cancelled: false, url: "https://albertsbar.dk/stand-up/", ticketUrl: null, description: "A planted line.", ...over,
});

describe("alberts", () => {
  test("is Aarhus's, and not Copenhagen's", () => {
    expect(sourcesOf(AARHUS)).toContain("alberts");
    expect(sourcesOf(KBH)).not.toContain("alberts");
  });

  test("a free show in Aarhus, with its point; only the asked day", () => {
    expect(itemsOf("alberts", { events: [row(), row({ id: "2030-12-18-2000", date: "2030-12-18" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "alberts:2030-12-17-2000", source: "alberts", kind: "event", title: "Open Mic Stand-up", date: DATE, time: "20:00", endTime: "22:00", venue: "Alberts",
        address: "Store Torv 3, 8000 Aarhus C", area: "aarhus", point: { lat: 56.15703, lng: 10.209 }, priceText: "Gratis entré", priceMin: 0, priceMax: 0, free: true,
        categories: ["Comedy"], indoor: true, url: "https://albertsbar.dk/stand-up/", extra: { description: "A planted line.", onSale: null },
      }),
    ]);
  });

  test("fetchDay runs the real command; a day inside the break the page tells of is whole and empty", async () => {
    const urls: string[] = [];
    const show = (day: string) => ({ "@type": "ComedyEvent", name: "Open Mic Stand-up – Alberts, Aarhus", startDate: `${day}T20:00:00+01:00`, endDate: `${day}T22:00:00+01:00`, offers: { price: 0 } });
    const graph = [{ "@type": "BarOrPub", name: "Alberts", geo: { latitude: 56.15703, longitude: 10.209 } }, show(DATE), show("2030-12-18"), show("2030-12-19")];
    const notice = "<p>Danske open mics: sidste gang tirsdag 17. december 2030 – vi er tilbage torsdag 19. december 2030.</p>";
    const fake = (async (input: RequestInfo | URL) => {
      urls.push(String(input instanceof Request ? input.url : input));
      return new Response(`<!doctype html><html><head><script type="application/ld+json">${JSON.stringify({ "@graph": graph })}</script></head><body><main>${notice}</main></body></html>`, { headers: { "content-type": "text/html; charset=utf-8" } });
    }) as unknown as typeof fetch;
    const day = (date: string) => fetchDay("alberts", date, { city: AARHUS, deps: { fetch: fake, stateRoot, retryDelays: [] } });
    const r = await day(DATE);
    expect(r).toMatchObject({ errors: [], calls: 1, complete: true });
    expect(urls).toEqual(["https://albertsbar.dk/stand-up/"]);
    expect(r.items).toMatchObject([{ id: "alberts:2030-12-17-2000", title: "Open Mic Stand-up", time: "20:00", area: "aarhus", free: true }]);
    expect(areaOf(AARHUS, r.items[0]!.point!)).toBe("aarhus");
    expect(await day("2030-12-18")).toMatchObject({ errors: [], complete: true, items: [] });
  });
});
