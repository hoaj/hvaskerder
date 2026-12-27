import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";
import { dateOf, rowsOf } from "../src/lib/events";

// Values are planted.
const showing = (over: Record<string, string | null> = {}) => ({ day: "12-28-2026", time: "12:00", friendsOnly: "", buy: "https://flow.ebillet.dk/billetter/1/90001/?org=1", reserve: "", ...over });
const film = (...showings: ReturnType<typeof showing>[]) => ({ title: "Planted Film", url: "https://grandteatret.dk/film/planted/", showings });

describe("the programme's rows", () => {
  test("the day is written month first", () => {
    expect(dateOf("01-03-2027")).toBe("2027-01-03");
    expect(dateOf("27-12-2026")).toBeNull();
  });

  test("a row a showing, its id ebillet's number, the reserve link when there is no buy link", () => {
    const { rows, unreadable } = rowsOf([film(showing(), showing({ time: "15:30", buy: "", reserve: "https://flow.ebillet.dk/billetter/1/90002/?org=1" }))]);
    expect(unreadable).toBe(0);
    expect(rows.map((r) => [r.id, r.date, r.time])).toEqual([["90001", "2026-12-28", "12:00"], ["90002", "2026-12-28", "15:30"]]);
  });

  test("a showing for the cinema's friends only is left out; one with no readable day is counted", () => {
    expect(rowsOf([film(showing({ friendsOnly: "1" }), showing({ day: null }))])).toEqual({ rows: [], unreadable: 1 });
  });
});

describe("event list", () => {
  let home: ReturnType<typeof tempHome>;
  beforeEach(() => (home = tempHome()));
  afterEach(() => home.cleanup());

  const day = (ahead: number) => new Date(Date.now() + ahead * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
  const run = async (body: string, date: string) => {
    const f = fakeFetch(() => new Response(`<html><body>${body}</body></html>`, { headers: { "content-type": "text/html" } }));
    const c = new Client(site, makeDeps(f.fetch, home.dir).deps, { confirm: false });
    return (await eventList.run((eventList.args as any).parse({ from: date }), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} })) as any;
  };
  const page = (date: string) => {
    const month = `${date.slice(5, 7)}-${date.slice(8)}-${date.slice(0, 4)}`;
    return `<div id="program"><div class="movie-item"><a class="movie-title" href="https://grandteatret.dk/film/planted/">Planted Film</a><div class="movie-data"><div class="ticket" data-day="${month}" data-friendsonly="" data-buy-link="" data-reserve-link="">19:30</div></div></div></div>`;
  };

  test("a day ahead is complete; today is not, as a begun showing may be gone", async () => {
    expect(await run(page(day(7)), day(7))).toMatchObject({ total: 1, complete: true });
    expect(await run(page(day(0)), day(0))).toMatchObject({ total: 1, complete: false });
  });

  test("a page whose films are no longer found is Drift, never an empty programme", async () => {
    const failed = await run(`<div id="program"><div class="film">changed</div></div>`, day(7)).catch((e) => e);
    expect(failed).toBeInstanceOf(Failure);
    expect(failed.kind).toBe("drift");
  });
});
