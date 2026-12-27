import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";
import { dateOf, rowsOf, timeOf } from "../src/lib/events";

// Values are planted.
const film = (days: { label: string | null; showings: { time: string | null; link: string | null }[] }[]) => ({ title: "Planted  Film", url: "https://gloria.dk/film/planted/", days });

describe("the programme's rows", () => {
  test("a day without a year is the one that falls on that weekday, nearest today", () => {
    expect(dateOf("Søn 27/12", "2026-12-27")).toBe("2026-12-27");
    expect(dateOf("Fre 1/1", "2026-12-27")).toBe("2027-01-01");
    expect(dateOf("Tors 31/12", "2027-01-01")).toBe("2026-12-31");
    expect(dateOf("Søn 21/3", "2026-12-27")).toBe("2027-03-21");
    expect(dateOf("Man 30/2", "2026-12-27")).toBeNull();
    expect(dateOf("I dag", "2026-12-27")).toBeNull();
    expect(timeOf("9.30")).toBe("09:30");
  });

  test("a row a showing, its id ebillet's number; one without a link has an id of its film and time", () => {
    const { rows, unreadable } = rowsOf([film([{ label: "Man 28/12", showings: [{ time: "12:00", link: "https://flow.ebillet.dk/billetter/1/90001?org=1" }, { time: "14:00", link: null }] }])], "2026-12-27");
    expect(unreadable).toBe(0);
    expect(rows.map((r) => [r.id, r.title, r.date, r.time, r.ticketUrl])).toEqual([
      ["90001", "Planted Film", "2026-12-28", "12:00", "https://flow.ebillet.dk/billetter/1/90001?org=1"],
      ["planted-2026-12-28-14:00", "Planted Film", "2026-12-28", "14:00", null],
    ]);
  });

  test("a showing whose day or time cannot be read is counted", () => {
    const showings = [{ time: "12:00", link: null }];
    expect(rowsOf([film([{ label: "snart", showings }, { label: "Man 28/12", showings: [{ time: "senere", link: null }] }])], "2026-12-27")).toEqual({ rows: [], unreadable: 2 });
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
    const label = `${["Søn", "Man", "Tirs", "Ons", "Tors", "Fre", "Lør"][new Date(`${date}T12:00:00Z`).getUTCDay()]} ${Number(date.slice(8))}/${Number(date.slice(5, 7))}`;
    return `<div class="subcontent-content"><div class="row"><div class="col-sm-9"><a href="https://gloria.dk/film/planted/"><h3>Planted Film</h3></a><div class="d-flex"><div class="day"><h4>${label}</h4><div class="time-grid"><div class="grid-item">19:30</div></div></div></div></div></div></div>`;
  };

  test("a day ahead is complete; today is not, as a begun showing may be gone", async () => {
    expect(await run(page(day(7)), day(7))).toMatchObject({ total: 1, complete: true });
    expect(await run(page(day(0)), day(0))).toMatchObject({ total: 1, complete: false });
  });

  test("a page whose films are no longer found is Drift, never an empty programme", async () => {
    const failed = await run(`<div class="subcontent-content"><div class="row">changed</div></div>`, day(7)).catch((e) => e);
    expect(failed).toBeInstanceOf(Failure);
    expect(failed.kind).toBe("drift");
  });
});
