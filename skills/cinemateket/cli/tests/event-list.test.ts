import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";
import { endOf, rowsOf, startOf, type Program } from "../src/lib/events";

// Values are planted.
const program = (showtimes: Program["showtimes"]): Program => ({
  showtimes,
  events: { "5001": { title: "Planted  Film", subtitle: "A planted series", description: "A planted\nfilm.", aliasId: "planted-film-5001" }, "5002": { title: null, aliasId: "planted-two-5002" } },
  films: { "7001": { title: "Planted Two", description: "The second planted film." } },
  series: { "3001": { title: "Planted Classics" } },
});
const show = (over: Partial<Program["showtimes"][string]> = {}) => ({ date: "2030-12-20T19:30:00", duration: 100, ticketUrl: "https://flow.ebillet.dk/billetter/1/90001/?org=156", eventId: 5001, filmIds: [7001], seriesIds: [3001], ...over });

describe("the programme's rows", () => {
  test("a row a showing, on Copenhagen's clock, with its end, series, the event's page and the ticket link", () => {
    const { rows, unreadable } = rowsOf(program({ "90001": show() }));
    expect(unreadable).toEqual([]);
    expect(rows).toEqual([
      expect.objectContaining({
        id: "90001", title: "Planted Film", date: "2030-12-20", time: "19:30", endTime: "21:10", venue: "Cinemateket", series: ["Planted Classics"],
        url: "https://www.dfi.dk/cinemateket/biograf/events/event/planted-film-5001", ticketUrl: "https://flow.ebillet.dk/billetter/1/90001/?org=156",
        description: "A planted series. A planted film.",
      }),
    ]);
  });

  test("an event with no title of its own has its film's; an end may pass midnight", () => {
    const [row] = rowsOf(program({ "90002": show({ eventId: 5002, date: "2030-12-20T23:00:00", duration: 90, ticketUrl: null }) })).rows;
    expect(row).toMatchObject({ title: "Planted Two", endTime: "00:30", ticketUrl: null, description: "The second planted film." });
    expect(endOf("10:00", null)).toBeNull();
    expect(startOf("2030-02-30T10:00:00")).toBeNull();
  });

  test("a showing with no film (a listening evening, a talk) says so", () => {
    expect(rowsOf(program({ "90001": show(), "90003": show({ filmIds: [] }) })).rows.map((r) => r.film)).toEqual([true, false]);
  });

  test("a showing with no start, or whose event is not in the programme, is counted with its day", () => {
    expect(rowsOf(program({ a: show({ date: "snart" }), b: show({ eventId: 1 }) }))).toEqual({ rows: [], unreadable: [null, "2030-12-20"] });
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
  const at = (date: string, n = 1) => program(Object.fromEntries(Array.from({ length: n }, (_, i) => [String(90001 + i), show({ date: `${date}T${String(12 + i).padStart(2, "0")}:00:00` })])));

  test("a day ahead is complete; today is not, as a begun showing may be gone", async () => {
    expect(await run(at(day(7)), day(7))).toMatchObject({ total: 1, complete: true });
    expect(await run(at(day(0)), day(0))).toMatchObject({ total: 1, complete: false });
  });

  test("only the asked days, soonest first; more than --limit is not complete; --query finds the series too", async () => {
    const r = await run(at(day(7), 3), day(7), { limit: 2 });
    expect(r).toMatchObject({ total: 3, complete: false });
    expect(r.events.map((e: any) => e.time)).toEqual(["12:00", "13:00"]);
    expect(await run(at(day(8)), day(7))).toMatchObject({ total: 0, complete: true });
    expect(await run(at(day(7)), day(7), { query: "classics" })).toMatchObject({ total: 1 });
  });

  test("a showing that cannot be read counts only on its own day, or on every day when its day cannot be read", async () => {
    const mixed = (bad: Record<string, unknown>) => program({ "90001": show({ date: `${day(7)}T12:00:00` }), "90009": show(bad) });
    expect(await run(mixed({ eventId: 1, date: `${day(9)}T12:00:00` }), day(7))).toMatchObject({ total: 1, unreadable: 0, complete: true });
    expect(await run(mixed({ eventId: 1, date: `${day(7)}T18:00:00` }), day(7))).toMatchObject({ total: 1, unreadable: 1, complete: false });
    expect(await run(mixed({ date: "snart" }), day(7))).toMatchObject({ total: 1, unreadable: 1, complete: false });
  });

  test("an empty programme is empty; showings none of which can be read are Drift", async () => {
    expect(await run(program({}), day(7))).toMatchObject({ total: 0, complete: true });
    const failed = await run(program({ "90001": show({ eventId: 1 }) }), day(7)).catch((e) => e);
    expect(failed).toBeInstanceOf(Failure);
    expect(failed.kind).toBe("drift");
  });
});
