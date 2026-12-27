/** Fællesskabets Hus in Nye, from its own calendar. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AARHUS from "../../cities/aarhus";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { sourcesOf } from "../../src/collect/types";
import { toEvents, type Row } from "../../src/events";
const DATE = "2031-01-14";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-faellesskabetshus-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "9001", title: "Yoga", date: DATE, time: "19:00", endTime: "20:15", venue: "Fællesskabets Hus", address: "Ringen 6, 8200 Aarhus N", area: "aarhus", organizer: null,
  priceDKK: 50, free: false, priceText: "50 kr.", soldOut: null, cancelled: false, url: "https://faellesskabetshus.dk/begivenhed/planted/", ticketUrl: null, description: "A planted line.", ...over,
});

describe("faellesskabetshus", () => {
  test("is a source of Aarhus, and leads the calendars", () => {
    const sources = sourcesOf(AARHUS);
    expect(sources.indexOf("faellesskabetshus")).toBeGreaterThanOrEqual(0);
    expect(sources.indexOf("faellesskabetshus")).toBeLessThan(sources.indexOf("kultunaut"));
  });

  test("its title says what it is and whether it is for children", () => {
    const titles = ["Yoga", "Åndedræt & meditation", "Romankoncert m. Planted", "Dansefest", "Biograf for børn", "Planted aften"];
    const items = itemsOf("faellesskabetshus", { events: [...titles.map((title, i) => row({ id: String(i), title })), row({ id: "later", date: "2031-01-15" })] }, DATE);
    expect(items.map((i) => [i.categories, i.audience])).toEqual([[["Yoga"], []], [["Meditation"], []], [["Koncert"], []], [["Dansefest"], []], [["Film"], ["børn"]], [[], []]]);
    expect(items[0]).toMatchObject({ id: "faellesskabetshus:0", venue: "Fællesskabets Hus", address: "Ringen 6, 8200 Aarhus N", area: "aarhus", priceMin: 50, priceMax: 50, free: false, indoor: true });
  });

  test("a concert that KultuNaut has too is one event, and the breathing after it another", () => {
    const kultunaut = { ...row({ title: "Romankoncert med Planted Skov Thomsen og EMV", time: "19:30", endTime: null, venue: "Fællesskabets Hus, Nye", address: null, url: "https://www.kultunaut.dk/perl/arrmore/type-nynaut?ArrNr=1" }), genres: ["Klassisk"] };
    const rows = [
      ...itemsOf("faellesskabetshus", { events: [row({ id: "1", title: "Romankoncert m. Planted Skov Thomsen og Ensemble Midt – Vest", time: "19:30", endTime: null }), row({ id: "2", title: "Åndedræt & meditation", time: "20:30" })] }, DATE),
      ...itemsOf("kultunaut", { events: [kultunaut] }, DATE),
    ] as unknown as Row[];
    expect(rows).toHaveLength(3);
    expect(toEvents(rows, DATE, { lead: sourcesOf(AARHUS) }).map((e) => [e.title, e.links.map((l) => l.source)])).toEqual([
      ["Romankoncert m. Planted Skov Thomsen og Ensemble Midt – Vest", ["faellesskabetshus", "kultunaut"]],
      ["Åndedræt & meditation", ["faellesskabetshus"]],
    ]);
  });

  test("fetchDay runs the real command and maps its rows", async () => {
    const urls: string[] = [];
    const event = { id: 1, title: "Yoga", description: "<p>Drop in for 50 kr. pr. klasse.</p>", url: "https://faellesskabetshus.dk/begivenhed/yoga/", all_day: false, start_date: `${DATE} 19:00:00`, end_date: `${DATE} 20:15:00`, cost: "", website: "", organizer: [], venue: [] };
    const fake = (async (input: RequestInfo | URL) => {
      urls.push(new URL(String(input instanceof Request ? input.url : input)).pathname);
      return Response.json({ events: [event, { ...event, id: 2, title: "Gudstjeneste" }], total: 2, total_pages: 1 });
    }) as unknown as typeof fetch;
    const r = await fetchDay("faellesskabetshus", DATE, { city: AARHUS, deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], calls: 1, complete: true, items: [{ title: "Yoga", time: "19:00", endTime: "20:15", priceMin: 50, categories: ["Yoga"], extra: { description: "Drop in for 50 kr. pr. klasse." } }] });
    expect(r.items).toHaveLength(1);
    expect(urls).toEqual(["/wp-json/tribe/events/v1/events"]);
  });
});
