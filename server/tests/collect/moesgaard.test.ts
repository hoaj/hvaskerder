/** Moesgaard Museum, from the feed of its own calendar on moesgaardmuseum.dk. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AARHUS from "../../cities/aarhus";
import { fetchDay, type Visit } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { SOURCES } from "../../src/collect/types";
import { showings } from "../../src/events/showings";

const DATE = "2030-01-12";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-moesgaard-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "showing-1", eventId: "tour", title: "Guidet tur: Planted", type: "guided_tour", date: DATE, time: "10:30", endTime: "11:30", venue: "Moesgaard Museum", address: "Moesgård Allé 15, 8270 Højbjerg", area: "aarhus",
  priceDKK: 150, free: false, priceText: "150 kr. for voksne", ageFrom: null, soldOut: null, cancelled: false, url: "https://moesgaardmuseum.dk/besoeg-os/kalender/planted", ticketUrl: null, description: "En planted tur.", ...over,
});
const later = row({ id: "showing-2", time: "12:15", endTime: "13:15" });
const items = (...rows: unknown[]) => itemsOf("moesgaard", { events: rows }, DATE);

describe("moesgaard", () => {
  test("is a source", () => expect(SOURCES).toContain("moesgaard"));

  test("a tour that starts twice a day is one event with both starts; only the asked day", () => {
    const found = items(row(), later, row({ id: "showing-3", date: "2030-01-13" }));
    expect(found).toEqual([
      expect.objectContaining({
        id: "moesgaard:tour", source: "moesgaard", kind: "event", title: "Guidet tur: Planted", date: DATE, time: "10:30", endTime: "13:15", times: ["10:30", "12:15"], endTimes: ["11:30", "13:15"],
        venue: "Moesgaard Museum", address: "Moesgård Allé 15, 8270 Højbjerg", area: "aarhus", priceText: "150 kr. for voksne", priceMin: 150, priceMax: 150, free: false, categories: ["Omvisning"], indoor: true,
        url: "https://moesgaardmuseum.dk/besoeg-os/kalender/planted", extra: { description: "En planted tur.", onSale: null },
      }),
    ]);
    expect(showings(found[0]!).map((s) => [s.start, s.end])).toEqual([[`${DATE}T10:30`, `${DATE}T11:30`], [`${DATE}T12:15`, `${DATE}T13:15`]]);
  });

  test("one start has no list of them; two events of a day stay two", () => {
    const [tour, talk] = items(row(), row({ id: "showing-4", eventId: "talk", title: "Planted", type: "lecture", time: "19:00", endTime: "20:15" }));
    expect(tour!.times).toBeUndefined();
    expect(talk).toMatchObject({ id: "moesgaard:talk", time: "19:00", endTime: "20:15", categories: ["Foredrag"] });
  });

  test("categories by the museum's kind, a concert by its title", () => {
    const of = (over: Record<string, unknown>) => items(row(over))[0]!.categories;
    expect(of({ type: "workshop" })).toEqual(["Workshop"]);
    expect(of({ type: "saturday_buffet" })).toEqual(["Brunch"]);
    expect(of({ type: "lectures_and_conversations", title: "Koncert: Planted" })).toEqual(["Koncert"]);
    expect(of({ type: null })).toEqual([]);
  });

  test("a start that is cancelled is left out, the event only when all are; sold out when all are", () => {
    expect(items(row({ cancelled: true }), later)[0]).toMatchObject({ time: "12:15", extra: { onSale: null } });
    expect(items(row({ cancelled: true }), later)[0]!.extra.cancelled).toBeUndefined();
    expect(items(row({ cancelled: true }))[0]!.extra.cancelled).toBe(true);
    expect(items(row({ soldOut: true }), later)[0]!.extra.onSale).toBeNull();
    expect(items(row({ soldOut: true }))[0]!.extra.onSale).toBe(false);
  });

  test("a visit runs the real command once for its dates and gives each its own", async () => {
    const urls: string[] = [];
    const showing = (id: string, start: string, end: string) => ({
      event: { id: "tour", title: "Planted", description: "<p>En planted tur.</p><ul><li><p>Pris: 150 kr. for voksne.</p></li></ul>", type: "guided_tours:guided_tour", url: "/besoeg-os/kalender/planted", cta_url: "" },
      event_date: { id, start_date: start, end_date: end, tag: "" },
    });
    const answer = {
      events: [
        { date: DATE, events: [showing("s1", `${DATE}T10:30:00`, `${DATE}T11:30:00`), showing("s2", `${DATE}T12:15:00`, `${DATE}T13:15:00`)] },
        { date: "2030-01-13", events: [showing("s3", "2030-01-13T11:30:00", "2030-01-13T12:30:00")] },
      ],
      total: 3, hasMore: false,
    };
    const fake = (async (input: RequestInfo | URL) => {
      urls.push(String(input instanceof Request ? input.url : input));
      return new Response(JSON.stringify(answer), { headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
    const visit: Visit = { dates: [DATE, "2030-01-13", "2030-01-14"] };
    const days = [];
    for (const date of visit.dates) days.push(await fetchDay("moesgaard", date, { city: AARHUS, visit, deps: { fetch: fake, stateRoot, retryDelays: [] } }));
    expect(days.map((d) => [d.errors, d.complete])).toEqual([[[], true], [[], true], [[], true]]);
    expect(days.map((d) => d.items.map((i) => [i.title, i.time, i.times]))).toEqual([[["Guidet tur: Planted", "10:30", ["10:30", "12:15"]]], [["Guidet tur: Planted", "11:30", undefined]], []]);
    expect(urls).toEqual(["https://moesgaardmuseum.dk/cms/events?queryByDate=true&dateFilter=all_dates&limit=100&offset=0"]);
  });
});
