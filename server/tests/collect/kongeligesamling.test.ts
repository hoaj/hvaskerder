/** Christiansborg Slot, Amalienborgmuseet and Rosenborg Slot, from denkongeligesamling.dk. Values are planted. */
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
const stateRoot = mkdtempSync(join(tmpdir(), "collect-kongeligesamling-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "tour-2031-01-08-1000", title: "Planted tour", type: "Særrundvisning", date: DATE, time: "10:00", endTime: null, venue: "Christiansborg Slot", address: "Prins Jørgens Gård 5, 1218 København K", area: "kbh",
  priceDKK: 250, free: null, priceText: "250 kr., KLUB: 200 kr.", soldOut: null, cancelled: false, url: "https://denkongeligesamling.dk/christiansborg-slot/kalender/tour/", ticketUrl: null, description: "A planted line.", ...over,
});
const one = (over: Record<string, unknown>) => itemsOf("kongeligesamling", { events: [row(over)] }, DATE)[0]!;
/** The point the city's table has for the row's house. */
const pointOf = (over: Record<string, unknown>) => placed(KBH, [one(over)] as any, new Map())[0]!.point;
const html = (body: string) => new Response(`<!doctype html><html><body>${body}</body></html>`, { headers: { "content-type": "text/html" } });

describe("kongeligesamling", () => {
  test("is Copenhagen's, and leads the calendars", () => {
    const sources = sourcesOf(KBH);
    expect(sources).toContain("kongeligesamling");
    for (const later of ["facebook", "kultunaut"] as const) expect(sources.indexOf("kongeligesamling")).toBeLessThan(sources.indexOf(later));
  });

  test("a special tour with its price; only the asked day", () => {
    expect(itemsOf("kongeligesamling", { events: [row(), row({ id: "2", date: "2031-01-09" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "kongeligesamling:tour-2031-01-08-1000", source: "kongeligesamling", kind: "event", title: "Planted tour", date: DATE, time: "10:00", endTime: null, venue: "Christiansborg Slot", address: "Prins Jørgens Gård 5, 1218 København K", area: "kbh",
        priceText: "250 kr., KLUB: 200 kr.", priceMin: 250, priceMax: 250, free: null, categories: ["Omvisning"], audience: [], indoor: true, extra: { description: "A planted line.", onSale: null },
      }),
    ]);
  });

  test("what the calendar's series are; for children; sold out, cancelled, and no hour", () => {
    const categories = (type: string | null) => one({ type }).categories;
    expect(["Kammeret", "Morgenkammeret", "Litteratursalon", "Spisekammeret", "Musikkammeret", "Kgl Værksted", "Rundvisning", "Kongens Have", "Kgl Sans", null].map(categories)).toEqual([["Foredrag"], ["Foredrag"], ["Foredrag"], ["Smagning"], ["Koncert"], ["Workshop"], ["Omvisning"], ["Omvisning"], [], []]);
    expect([one({ type: "Børn & familie" }).audience, one({ title: "Koncert for børn" }).audience]).toEqual([["børn"], ["børn"]]);
    expect(one({ type: "Kongens Have" }).indoor).toBe(false);
    expect(one({ soldOut: true, cancelled: true }).extra).toMatchObject({ onSale: false, cancelled: true });
    expect(one({ time: null }).time).toBeNull();
  });

  test("each castle is on the map, Amalienborg by its name, as it has no house number", () => {
    const points = [{}, { venue: "Amalienborgmuseet", address: "Christian VIII's Palæ, 1257 København K" }, { venue: "Rosenborg Slot", address: "Øster Voldgade 4A, 1350 København K" }].map(pointOf);
    expect(points.map((p) => p && areaOf(KBH, p))).toEqual(["1", "1", "1"]);
    expect(new Set(points.map((p) => `${p?.lat} ${p?.lng}`)).size).toBe(3);
  });

  test("fetchDay runs the real command on the calendar and the event's page", async () => {
    const asked: string[] = [];
    const entry = { name: "Planted tour", startDate: "2031-01-08T00:00:00", endDate: "2031-01-20T00:00:00", location: "Christiansborg Slot", description: "Text.", type: "Rundvisning", url: "/christiansborg-slot/kalender/tour/", isSoldOut: true };
    const fact = (k: string, v: string) => `<div><div class="font-bold">${k}</div><div>${v}</div></div>`;
    const fake = (async (input: RequestInfo | URL) => {
      const { pathname } = new URL(String(input instanceof Request ? input.url : input));
      asked.push(pathname);
      return pathname === "/api/events"
        ? Response.json([entry, { ...entry, name: "Daglig rundvisning", url: "/christiansborg-slot/kalender/daily/" }])
        : html(`<main>${fact("Lokation", "Riddersalen")}${fact("Dato", "8. og 20. januar kl. 11 og 13")}${fact("Pris", "30 kr. + entré")}</main><footer><i itemprop="streetAddress">Christiansborg Slot - Prins Jørgens Gård 5</i><i itemprop="postalCode">1218</i><i itemprop="addressLocality">København K</i></footer>`);
    }) as unknown as typeof fetch;
    const r = await fetchDay("kongeligesamling", DATE, { city: KBH, deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], complete: true });
    expect(asked).toEqual(["/api/events", "/christiansborg-slot/kalender/tour/"]);
    expect(r.items).toMatchObject([{ time: "11:00", priceText: "30 kr. + entré", priceMin: null, free: null, extra: { onSale: false } }, { time: "13:00" }]);
  });
});
