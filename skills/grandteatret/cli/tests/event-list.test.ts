import { describe, expect, test } from "bun:test";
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
