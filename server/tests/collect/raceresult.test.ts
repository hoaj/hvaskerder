/** race result's event calendar: a race in the city, from its list, its page and its registration form. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AARHUS from "../../cities/aarhus";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { SOURCES } from "../../src/collect/types";

const DATE = "2030-12-31";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-raceresult-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "1", title: "Planted Half", date: DATE, time: "09:00", endTime: null, venue: null, address: "Plantevej 1, 2100 København", area: "kbh",
  categories: ["Løb"], sport: "Running", distances: [{ name: "21 km", time: "09:00" }], organiser: "Planted.dk", free: false, priceMinDKK: 199, priceMaxDKK: 199,
  priceText: "199 kr.", registrationOpen: true, soldOut: false, cancelled: false, url: "https://my.raceresult.com/1/registration", ticketUrl: "https://my.raceresult.com/1/registration",
  description: "Distancer: 21 km (09:00).\nArrangør: Planted.dk.", ...over,
});

describe("raceresult", () => {
  test("is a source", () => expect(SOURCES).toContain("raceresult"));

  test("a run: out of doors, its fee, the registration page as the link; only the asked day", () => {
    expect(itemsOf("raceresult", { events: [row(), row({ id: "2", date: "2030-01-01" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "raceresult:1", source: "raceresult", title: "Planted Half", date: DATE, time: "09:00", address: "Plantevej 1, 2100 København",
        priceMin: 199, priceMax: 199, priceText: "199 kr.", free: false, categories: ["Løb"], indoor: false, url: "https://my.raceresult.com/1/registration",
        extra: { description: "Distancer: 21 km (09:00). Arrangør: Planted.dk.", onSale: null },
      }),
    ]);
  });

  test("a sport that may be indoors or out says neither; sold out and cancelled", () => {
    expect(itemsOf("raceresult", { events: [row({ categories: ["Svømning"] })] }, DATE)[0]).toMatchObject({ indoor: null });
    expect(itemsOf("raceresult", { events: [row({ soldOut: true })] }, DATE)[0]!.extra).toMatchObject({ onSale: false });
    expect(itemsOf("raceresult", { events: [row({ cancelled: true })] }, DATE)[0]!.extra).toMatchObject({ cancelled: true });
  });

  for (const [city, bounds, town, postcode] of [[undefined, "12.42,55.58,12.77,55.75", "København Ø", "2100"], [AARHUS, "9.64,55.89,10.7,56.43", "Aarhus", "8000"]] as const) {
    test(`fetchDay runs the real command for ${city?.id ?? "kbh"} and maps its rows`, async () => {
      const urls: URL[] = [];
      const fake = (async (input: RequestInfo | URL) => {
        const url = new URL(String(input instanceof Request ? input.url : input));
        urls.push(url);
        if (url.pathname === "/RREvents/list")
          return Response.json([{ Mode: "map", Label: "", HasMore: false, Events: [{ id: 7, eventType: 0, eventTypeName: "Running", name: "PLANTED RUN", dateFrom: DATE, dateTo: DATE, location: town, countryCode: "DK", lat: 1, lng: 2, countryName: "Denmark", region: "", hasLogo: false, isFavorite: false, distances: "5K" }] }]);
        if (url.pathname === "/7/") {
          const ld = { "@type": "Event", name: "PLANTED RUN", startDate: DATE, location: { address: { streetAddress: "Plantevej 2", addressLocality: town, postalCode: postcode } }, organizer: { name: "Planted" } };
          return new Response(`<!doctype html><html><head><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body></body></html>`, { headers: { "content-type": "text/html; charset=utf-8" } });
        }
        if (url.pathname === "/7/registration/config")
          return Response.json({ Registrations: [{ Contests: [{ Name: "5 km", Start: `${DATE}T10:00:00+01:00`, EntryFees: [{ RegStart: "2020-01-01T00:00:00Z", RegEnd: "2099-01-01T00:00:00Z", Fee: 120, Currency: "DKK" }], SlotsLeft: -1 }] }] });
        return new Response("not found", { status: 404 });
      }) as unknown as typeof fetch;
      const r = await fetchDay("raceresult", DATE, { deps: { fetch: fake, stateRoot, retryDelays: []}, ...(city && { city }) });
      expect(r).toMatchObject({ errors: [], complete: true });
      expect(urls.map((u) => u.pathname)).toEqual(["/RREvents/list", "/7/", "/7/registration/config"]);
      expect(urls[0]!.searchParams.get("bounds")).toBe(bounds);
      expect(r.items).toMatchObject([{ id: "raceresult:7", title: "Planted Run", time: "10:00", address: `Plantevej 2, ${postcode} ${town}`, priceMin: 120, indoor: false, url: "https://my.raceresult.com/7/registration" }]);
    });
  }
});
