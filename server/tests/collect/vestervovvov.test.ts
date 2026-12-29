/** Vester Vov Vov's showings, from its ticket app's programme. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { SOURCES } from "../../src/collect/types";
const DATE = "2030-12-20";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-vestervovvov-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "90001", title: "Planted Film", date: DATE, time: "19:30", endTime: null, venue: "Cafébiograf Vester Vov Vov", address: "Absalonsgade 5, 1658 København V", area: "kbh",
  priceDKK: 110, priceMinDKK: null, priceMaxDKK: null, free: false, priceText: "110 kr.", soldOut: null, cancelled: false, url: "https://vestervovvov.dk/filmdetaljer?movieId=7001", ticketUrl: null,
  description: "English subtitles. A planted film.", ...over,
});

describe("vestervovvov", () => {
  test("is a source", () => expect(SOURCES).toContain("vestervovvov"));

  test("a showing is a film indoors at the cinema, with its price; only the asked day", () => {
    expect(itemsOf("vestervovvov", { events: [row(), row({ id: "90002", date: "2001-01-01" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "vestervovvov:90001", title: "Planted Film", time: "19:30", venue: "Cafébiograf Vester Vov Vov", categories: ["Film"], audience: [], indoor: true,
        priceMin: 110, priceMax: 110, free: false, url: "https://vestervovvov.dk/filmdetaljer?movieId=7001",
      }),
    ]);
  });

  test("BørneBiffen is for children", () => {
    expect(itemsOf("vestervovvov", { events: [row({ title: "BørneBiffen i Vester Vov Vov 3-4 år", priceDKK: 20 })] }, DATE)[0]).toMatchObject({ audience: ["børn"], priceMin: 20 });
  });

  test("fetchDay runs the real command on the programme and maps its rows", async () => {
    const urls: string[] = [];
    const programme = {
      movies: [{ id: 7001, name: "PLANTED FILM", names: { da: "Planted Film" }, descriptions: { da: "A planted film." } }],
      showtimes: [{ id: 90001, movieId: 7001, dateTime: `${DATE}T19:30:00+01:00`, type: { name: "Engelske undertekster" }, freeSeats: 12, minPrice: "110", maxPrice: "110" }],
    };
    const fake = (async (input: RequestInfo | URL) => {
      urls.push(String(input instanceof Request ? input.url : input));
      return Response.json(programme);
    }) as unknown as typeof fetch;
    const r = await fetchDay("vestervovvov", DATE, { deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], calls: 1, complete: true });
    expect(urls).toEqual(["https://billet.vestervovvov.dk/api/movies?organizerIds=214"]);
    expect(r.items).toMatchObject([{ id: "vestervovvov:90001", title: "Planted Film", time: "19:30", date: DATE, priceMin: 110, extra: { description: "English subtitles. A planted film." } }]);
  });
});
