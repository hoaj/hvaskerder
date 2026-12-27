/** Gloria Biograf's showings, from its own programme on gloria.dk. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { SOURCES } from "../../src/collect/types";
// the programme gives no year, so the skill reads the day as the one nearest today: a day next week, not a fixed one
const DATE = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
const WEEKDAY = ["Søn", "Man", "Tirs", "Ons", "Tors", "Fre", "Lør"][new Date(`${DATE}T12:00:00Z`).getUTCDay()]!;
const LABEL = `${WEEKDAY} ${Number(DATE.slice(8))}/${Number(DATE.slice(5, 7))}`;
const stateRoot = mkdtempSync(join(tmpdir(), "collect-gloria-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "90001", title: "Planted Film", date: DATE, time: "19:30", endTime: null, venue: "Gloria Biograf", address: "Rådhuspladsen 59, 1550 København V", area: "kbh",
  priceDKK: null, free: null, priceText: null, soldOut: null, cancelled: false, url: "https://gloria.dk/film/planted/", ticketUrl: null, description: null, ...over,
});

describe("gloria", () => {
  test("is a source", () => expect(SOURCES).toContain("gloria"));

  test("a showing is a film indoors at the cinema, with no price; only the asked day", () => {
    expect(itemsOf("gloria", { events: [row(), row({ id: "90002", date: "2001-01-01" })] }, DATE)).toEqual([
      expect.objectContaining({ id: "gloria:90001", title: "Planted Film", time: "19:30", venue: "Gloria Biograf", categories: ["Film"], indoor: true, free: null, url: "https://gloria.dk/film/planted/" }),
    ]);
  });

  test("fetchDay runs the real command on the programme and maps its rows", async () => {
    const fake = (async () => new Response(`<html><body><div class="subcontent-content"><div class="row"><div class="col-sm-9"><a href="https://gloria.dk/film/planted/"><h3>Planted Film</h3></a><div class="d-flex"><div class="day"><h4>${LABEL}</h4><div class="time-grid"><div class="grid-item"><a href="https://flow.ebillet.dk/billetter/1/90001?org=1">19:30</a></div></div></div></div></div></div></div></body></html>`, { headers: { "content-type": "text/html" } })) as unknown as typeof fetch;
    const r = await fetchDay("gloria", DATE, { deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], calls: 1 });
    expect(r.items).toMatchObject([{ id: "gloria:90001", title: "Planted Film", time: "19:30", date: DATE }]);
  });
});
