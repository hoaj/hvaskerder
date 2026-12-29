import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";
import { copenhagen, priceOf, rowsOf } from "../src/lib/events";

// Values are planted.
const movie = { id: 7001, name: "PLANTED FILM", names: { da: "Planted  Film" }, descriptions: { da: "A planted\r\nfilm." } };
const show = (over: Record<string, unknown> = {}) => ({ id: 90001, movieId: 7001, dateTime: "2030-12-20T19:30:00+01:00", type: { name: "Vises med danske undertekster" }, freeSeats: 12, minPrice: "110", maxPrice: "110", ...over });

describe("the programme's rows", () => {
  test("a row a showing, in Copenhagen's clock, its id ebillet's number, linking to the film's page", () => {
    const { rows, unreadable } = rowsOf({ movies: [movie], showtimes: [show(), show({ id: 90002, dateTime: "2030-07-01T08:15:00Z" })] });
    expect(unreadable).toEqual([]);
    expect(rows.map((r) => [r.id, r.title, r.date, r.time, r.priceDKK, r.priceText, r.url, r.description])).toEqual([
      ["90001", "Planted Film", "2030-12-20", "19:30", 110, "110 kr.", "https://vestervovvov.dk/filmdetaljer?movieId=7001", "A planted film."],
      ["90002", "Planted Film", "2030-07-01", "10:15", 110, "110 kr.", "https://vestervovvov.dk/filmdetaljer?movieId=7001", "A planted film."],
    ]);
  });

  test("English subtitles are said first; no free seats is sold out", () => {
    const [row] = rowsOf({ movies: [movie], showtimes: [show({ type: { name: "Engelske undertekster" }, freeSeats: 0 })] }).rows;
    expect(row).toMatchObject({ description: "English subtitles. A planted film.", soldOut: true });
  });

  test("a price is one amount, a range, or unknown, never free", () => {
    expect(priceOf({ minPrice: "90", maxPrice: "130" })).toEqual({ priceDKK: null, priceMinDKK: 90, priceMaxDKK: 130, free: false, priceText: "90-130 kr." });
    expect(priceOf({ minPrice: "", maxPrice: null })).toMatchObject({ priceDKK: null, free: null });
    expect(priceOf({ minPrice: "0", maxPrice: "0" })).toMatchObject({ priceDKK: null, free: null });
  });

  test("a showing with no start, or of a film the programme does not name, is counted", () => {
    expect(rowsOf({ movies: [movie], showtimes: [show({ dateTime: "snart" }), show({ movieId: 1 })] })).toEqual({ rows: [], unreadable: [null, "2030-12-20"] });
    expect(copenhagen("2030-12-20T19:30:00")).toBeNull();
  });
});

describe("event list", () => {
  let home: ReturnType<typeof tempHome>;
  beforeEach(() => (home = tempHome()));
  afterEach(() => home.cleanup());

  const day = (ahead: number) => new Date(Date.now() + ahead * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
  const run = async (body: unknown, date: string, extra: Record<string, unknown> = {}) => {
    const f = fakeFetch(() => Response.json(body));
    const c = new Client(site, makeDeps(f.fetch, home.dir).deps, { confirm: false });
    return (await eventList.run((eventList.args as any).parse({ from: date, ...extra }), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} })) as any;
  };
  const programme = (date: string, n = 1) => ({
    organizers: [],
    movies: [movie],
    showtimes: Array.from({ length: n }, (_, i) => show({ id: 90001 + i, dateTime: `${date}T${String(12 + i).padStart(2, "0")}:00:00+01:00` })),
  });

  test("a day ahead is complete; today is not, as a begun showing may be gone", async () => {
    expect(await run(programme(day(7)), day(7))).toMatchObject({ total: 1, complete: true });
    expect(await run(programme(day(0)), day(0))).toMatchObject({ total: 1, complete: false });
  });

  test("only the asked days, soonest first; more than --limit is not complete", async () => {
    const r = await run(programme(day(7), 3), day(7), { limit: 2 });
    expect(r).toMatchObject({ total: 3, complete: false });
    expect(r.events.map((e: any) => e.time)).toEqual(["12:00", "13:00"]);
    expect(await run(programme(day(8)), day(7))).toMatchObject({ total: 0, complete: true });
  });

  test("a showing that cannot be read counts only on its own day, or on every day when its day cannot be read", async () => {
    const mixed = (bad: Record<string, unknown>) => ({ movies: [movie], showtimes: [show({ dateTime: `${day(7)}T12:00:00+01:00` }), show({ id: 90009, ...bad })] });
    expect(await run(mixed({ movieId: 1, dateTime: `${day(9)}T12:00:00+01:00` }), day(7))).toMatchObject({ total: 1, unreadable: 0, complete: true });
    expect(await run(mixed({ movieId: 1, dateTime: `${day(7)}T18:00:00+01:00` }), day(7))).toMatchObject({ total: 1, unreadable: 1, complete: false });
    expect(await run(mixed({ dateTime: "snart" }), day(7))).toMatchObject({ total: 1, unreadable: 1, complete: false });
  });

  test("an empty programme is empty; showings none of which can be read are Drift", async () => {
    expect(await run({ movies: [], showtimes: [] }, day(7))).toMatchObject({ total: 0, complete: true });
    const failed = await run({ movies: [], showtimes: [show()] }, day(7)).catch((e) => e);
    expect(failed).toBeInstanceOf(Failure);
    expect(failed.kind).toBe("drift");
  });
});
