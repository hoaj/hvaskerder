/** Grand Teatret's showings, from its own programme on grandteatret.dk. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { SOURCES } from "../../src/collect/types";
const DATE = "2030-12-20";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-grandteatret-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "90001", title: "Planted Film", date: DATE, time: "19:30", endTime: null, venue: "Grand Teatret", address: "Mikkel Bryggers Gade 8, 1460 København K", area: "kbh",
  priceDKK: null, free: null, priceText: null, soldOut: null, cancelled: false, url: "https://grandteatret.dk/film/planted/", ticketUrl: null, description: null, ...over,
});

describe("grandteatret", () => {
  test("is a source", () => expect(SOURCES).toContain("grandteatret"));

  test("a showing is a film indoors at the cinema, with no price; only the asked day", () => {
    expect(itemsOf("grandteatret", { events: [row(), row({ id: "90002", date: "2030-12-21" })] }, DATE)).toEqual([
      expect.objectContaining({ id: "grandteatret:90001", title: "Planted Film", time: "19:30", venue: "Grand Teatret", categories: ["Film"], indoor: true, free: null, url: "https://grandteatret.dk/film/planted/" }),
    ]);
  });

  test("fetchDay runs the real command on the programme and maps its rows", async () => {
    const fake = (async () => new Response(`<html><body><div id="program"><div class="movie-item"><a class="movie-title" href="https://grandteatret.dk/film/planted/">Planted Film</a><div class="movie-data"><div class="ticket" data-day="12-20-2030" data-friendsonly="" data-buy-link="https://flow.ebillet.dk/billetter/1/90001/?org=1" data-reserve-link="">19:30</div></div></div></div></body></html>`, { headers: { "content-type": "text/html" } })) as unknown as typeof fetch;
    const r = await fetchDay("grandteatret", DATE, { deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], calls: 1 });
    expect(r.items).toMatchObject([{ id: "grandteatret:90001", title: "Planted Film", time: "19:30", date: DATE }]);
  });
});
