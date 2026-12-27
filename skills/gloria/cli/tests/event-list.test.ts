import { describe, expect, test } from "bun:test";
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
