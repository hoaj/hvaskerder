/** Cinemateket's showings, from its programme on DFI's data service. Values are planted. */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchDay } from "../../src/collect/fetch-day";
import { itemsOf } from "../../src/collect/sources";
import { SOURCES } from "../../src/collect/types";
import { toEvents } from "../../src/events";
const DATE = "2030-12-20";
const stateRoot = mkdtempSync(join(tmpdir(), "collect-cinemateket-test-"));
process.on("exit", () => rmSync(stateRoot, { recursive: true, force: true }));
const row = (over: Record<string, unknown> = {}) => ({
  id: "90001", title: "Planted Noir", date: DATE, time: "17:00", endTime: "18:40", venue: "Cinemateket", address: "Gothersgade 55, 1123 København K", area: "kbh",
  priceDKK: null, free: null, priceText: null, soldOut: null, cancelled: false, url: "https://www.dfi.dk/cinemateket/biograf/events/event/planted-noir-5001",
  ticketUrl: "https://flow.ebillet.dk/billetter/1/90001/?org=156", series: ["Planted Noir Series"], film: true, description: "A planted film.", ...over,
});

describe("cinemateket", () => {
  test("is a source", () => expect(SOURCES).toContain("cinemateket"));

  test("a showing is a film indoors at the cinema, its series among the categories, with no price; only the asked day", () => {
    expect(itemsOf("cinemateket", { events: [row(), row({ id: "90002", date: "2001-01-01" })] }, DATE)).toEqual([
      expect.objectContaining({
        id: "cinemateket:90001", title: "Planted Noir", time: "17:00", endTime: "18:40", venue: "Cinemateket", categories: ["Film", "Planted Noir Series"], audience: [], indoor: true, free: null,
        url: "https://www.dfi.dk/cinemateket/biograf/events/event/planted-noir-5001",
      }),
    ]);
  });

  test("a showing with no film, a listening evening or a talk, is no film: only its series are its categories", () => {
    expect(itemsOf("cinemateket", { events: [row({ film: false, series: ["Musik i Mørket"] })] }, DATE)[0]!.categories).toEqual(["Musik i Mørket"]);
  });

  test("BørneBiffen, the family films, the myths and the film clubs are for children", () => {
    for (const series of ["Børnebiffen", "Familiefilm", "Hobbitter, løvehjerter og mumitrolde", "Cinematekets Filmklub 2027 - 7-10 år"]) {
      expect([series, itemsOf("cinemateket", { events: [row({ series: [series] })] }, DATE)[0]!.audience]).toEqual([series, ["børn"]]);
    }
  });

  test("a showing kultunaut also lists, with the series after its title, is one event", () => {
    const own = itemsOf("cinemateket", { events: [row()] }, DATE);
    const kultunaut = itemsOf("kultunaut", { events: [{ id: "k1", title: "Planted Noir - Planted Noir Series", date: DATE, time: "17:00", endTime: null, venue: "Cinemateket", address: null, area: "kbh", url: "https://www.kultunaut.dk/planted" }] }, DATE);
    expect(toEvents([...kultunaut, ...own], DATE).map((e) => [e.title, e.start, e.links.map((l) => l.source)])).toEqual([["Planted Noir", `${DATE}T17:00`, ["cinemateket", "kultunaut"]]]);
  });

  test("fetchDay runs the real command on the programme and maps its rows", async () => {
    const urls: string[] = [];
    const program = {
      showtimes: { "90001": { date: `${DATE}T17:00:00`, duration: 100, ticketUrl: "https://flow.ebillet.dk/billetter/1/90001/?org=156", eventId: 5001, filmIds: [7001], seriesIds: [3001] } },
      events: { "5001": { title: "Planted Noir", subtitle: null, description: "A planted film.", aliasId: "planted-noir-5001" } },
      films: { "7001": { title: "Planted Noir", description: null } },
      series: { "3001": { title: "Planted Noir Series" } },
    };
    const fake = (async (input: RequestInfo | URL) => {
      urls.push(String(input instanceof Request ? input.url : input));
      return Response.json(program);
    }) as unknown as typeof fetch;
    const r = await fetchDay("cinemateket", DATE, { deps: { fetch: fake, stateRoot, retryDelays: [] } });
    expect(r).toMatchObject({ errors: [], calls: 1, complete: true });
    expect(urls).toEqual(["https://data.dfi.dk/v2/cinemateket/Program"]);
    expect(r.items).toMatchObject([{ id: "cinemateket:90001", title: "Planted Noir", time: "17:00", endTime: "18:40", date: DATE, categories: ["Film", "Planted Noir Series"] }]);
  });
});
