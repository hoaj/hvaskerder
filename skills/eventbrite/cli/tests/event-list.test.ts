import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import eventList, { PAUSE } from "../src/commands/event-list";
import { failure, tempHome } from "./helpers";

// The program is a fake: a script that prints the file the test wrote for the place, the filter and the page.
const DAY = 86_400_000;
const day = (n: number) => new Date(Date.now() + n * DAY).toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
const venue = (o: object = {}) => ({ name: "Planted Bar", address: "1 Plantevej, 2200 København", city: "København", country: "DK", lat: 55.6, lng: 12.5, ...o });
const event = (id: string, o: object = {}) => ({
  id, name: `Planted ${id}`, summary: `About ${id}.`, start: `${day(3)}T19:00`, end: `${day(3)}T21:00`, timezone: "Europe/Copenhagen", online: false, cancelled: null,
  url: `https://www.eventbrite.dk/e/${id}`, venue: venue(), organizerId: "9", tags: ["Hobbies & Special Interest"], image: null, ...o,
});

let home: ReturnType<typeof tempHome>;
const saved = { ...process.env };
const pause = PAUSE.ms;

beforeEach(() => {
  home = tempHome();
  PAUSE.ms = 0;
  const bin = join(home.dir, "bin");
  writeFileSync(bin, `#!/bin/sh\necho "$*" >> ${home.dir}/calls\nkind=all\ncase "$*" in *--free*) kind=free;; esac\nfor page; do :; done\nf=${home.dir}/$kind-$page\ncat "$f" || exit 1\nexit $(cat "$f.exit" 2>/dev/null || echo 0)\n`);
  chmodSync(bin, 0o755);
  process.env = { PATH: saved.PATH, HOME: home.dir, SITE_CLI_HOME: join(home.dir, "state"), EVENTBRITE_BIN: bin };
  answer("all", 1, []);
  answer("free", 1, []);
});
afterEach(() => {
  process.env = { ...saved };
  PAUSE.ms = pause;
  home.cleanup();
});
const answer = (kind: "all" | "free", page: number, events: object[], pageCount = 1) =>
  writeFileSync(join(home.dir, `${kind}-${page}`), JSON.stringify({ place: "planted", page, pageCount, total: events.length, events }));
const refuse = (kind: "all" | "free", page: number, exit: number, error: object) => {
  writeFileSync(join(home.dir, `${kind}-${page}`), JSON.stringify({ error }));
  writeFileSync(join(home.dir, `${kind}-${page}.exit`), String(exit));
};
const calls = () => (existsSync(join(home.dir, "calls")) ? readFileSync(join(home.dir, "calls"), "utf8").trim().split("\n") : []);
const run = async (args: object = {}) => (await eventList.run((eventList.args as any).parse({ from: day(1), to: day(14), ...args }), { note: () => {} } as never)) as any;
const ids = (r: any) => r.events.map((e: any) => e.id);

describe("event list", () => {
  test("a row, from the city's place, between the asked dates", async () => {
    answer("all", 1, [event("a")]);
    const r = await run();
    expect(r).toEqual({
      complete: true,
      events: [
        {
          id: "a", title: "Planted a", date: day(3), time: "19:00", endTime: "21:00", venue: "Planted Bar", address: "1 Plantevej, 2200 København", point: { lat: 55.6, lng: 12.5 }, area: "kbh",
          priceText: null, priceDKK: null, free: null, soldOut: null, cancelled: false, url: "https://www.eventbrite.dk/e/a", ticketUrl: "https://www.eventbrite.dk/e/a", description: "About a.",
          categories: ["Hobbies & Special Interest"], organizerId: "9",
        },
      ],
    });
    expect((eventList.output as any).safeParse(r).success).toBe(true);
    expect(calls()).toEqual([
      `event search --place denmark--copenhagen --from ${day(1)} --to ${day(14)} --page 1`,
      `event search --place denmark--copenhagen --from ${day(1)} --to ${day(14)} --free --page 1`,
    ]);
  });

  test("--city: Aarhus is its own place; Svendborg is refused", async () => {
    expect((eventList.args as any).safeParse({ city: "svendborg" }).success).toBe(false);
    answer("all", 1, [event("a", { venue: venue({ address: "2 Plantevej, 8000 Aarhus", city: "Aarhus" }) }), event("b")]);
    const r = await run({ city: "aarhus" });
    expect(r.events.map((e: any) => [e.id, e.area])).toEqual([["a", "aarhus"]]);
    expect(calls()[0]).toContain("--place denmark--aarhus");
  });

  test("the postcode decides whether a place is in the city, the town when there is none", async () => {
    answer("all", 1, [
      event("in"),
      event("out", { venue: venue({ address: "1 Plantevej, 2800 Kongens Lyngby" }) }),
      event("town", { venue: venue({ address: "Plantevej", city: "Valby" }) }),
      event("away", { venue: venue({ address: null, city: "Roskilde" }) }),
    ]);
    expect(ids(await run())).toEqual(["in", "town"]);
  });

  test("online events and events without a place are left out", async () => {
    answer("all", 1, [event("online", { online: true }), event("nowhere", { venue: null }), event("unmarked", { venue: venue({ address: "Online Event, 2200 København" }) })]);
    expect(ids(await run())).toEqual([]);
  });

  test("guided tours are left out", async () => {
    answer("all", 1, [event("t", { tags: ["Travel", "Travel & Outdoor", "Tour"] })]);
    expect(ids(await run())).toEqual([]);
  });

  test("self-guided games for visitors are left out, a game night is not", async () => {
    const travel = { tags: ["Travel", "Travel & Outdoor"] };
    answer("all", 1, [
      event("a", { ...travel, name: "Explore with a Scavenger Hunt" }),
      event("b", { ...travel, name: "Outdoor escape game" }),
      event("c", { ...travel, name: "Treasure hunt in town" }),
      event("d", { ...travel, name: "Skattejagt i byen" }),
      event("e", { name: "Escape game night" }),
    ]);
    expect(ids(await run())).toEqual(["e"]);
  });

  test("private bookings are left out", async () => {
    answer("all", 1, [event("a", { name: "Private tasting" }), event("b", { name: "Privat smagning" }), event("c", { name: "Privatøkonomi for alle" })]);
    expect(ids(await run())).toEqual(["c"]);
  });

  test("an event whose time zone has another clock than Copenhagen's is left out, one with the same clock is not", async () => {
    answer("all", 1, [event("a", { timezone: "Europe/London" }), event("b", { timezone: "Europe/Budapest" }), event("c", { timezone: null }), event("d", { start: `${day(3)}T19:00`, timezone: "America/New_York" })]);
    expect(ids(await run())).toEqual(["b", "c"]);
  });

  test("test drives of a shop's product are left out", async () => {
    answer("all", 1, [event("a", { name: "Test Drive the Leica Q" }), event("b", { name: "Test-drive a camera" }), event("c", { name: "Prøvetur på elcykel" })]);
    expect(ids(await run())).toEqual([]);
  });

  test("cancelled events only when asked for", async () => {
    answer("all", 1, [event("a", { cancelled: true })]);
    expect(ids(await run())).toEqual([]);
    expect((await run({ includeCancelled: true })).events).toMatchObject([{ id: "a", cancelled: true }]);
  });

  test("free is true for what the free search lists, else unknown", async () => {
    answer("all", 1, [event("a"), event("b")]);
    answer("free", 1, [event("b")]);
    expect((await run()).events.map((e: any) => [e.id, e.free])).toEqual([["a", null], ["b", true]]);
  });

  test("every page is read, soonest first", async () => {
    answer("all", 1, [event("late", { start: `${day(5)}T10:00`, end: null })], 2);
    answer("all", 2, [event("soon")], 2);
    answer("free", 1, [], 2);
    answer("free", 2, [event("soon")], 2);
    const r = await run();
    expect(r.events.map((e: any) => [e.id, e.free])).toEqual([["soon", true], ["late", null]]);
    expect(r.complete).toBe(true);
    expect(calls()).toHaveLength(4);
  });

  test("an end only when it is after the start and less than a day later", async () => {
    answer("all", 1, [
      event("night", { end: `${day(4)}T02:00` }),
      event("days", { end: `${day(5)}T02:00` }),
      event("same", { end: `${day(3)}T19:00` }),
    ]);
    expect(Object.fromEntries((await run()).events.map((e: any) => [e.id, e.endTime]))).toEqual({ night: "02:00", days: null, same: null });
  });

  test("a period that takes in today is incomplete", async () => {
    expect((await run({ from: day(0), to: day(2) })).complete).toBe(false);
  });

  test("a page that fails: what was read is returned, incomplete", async () => {
    answer("all", 1, [event("a")], 2);
    refuse("all", 2, 5, { kind: "network", message: "too many (HTTP 429)" });
    expect(await run()).toMatchObject({ complete: false, events: [{ id: "a" }] });
  });

  test("a free search that fails leaves free unknown, incomplete", async () => {
    answer("all", 1, [event("a")]);
    refuse("free", 1, 3, { kind: "drift", message: "changed" });
    expect(await run()).toMatchObject({ complete: false, events: [{ id: "a", free: null }] });
  });

  test("more events than --limit: cut, incomplete", async () => {
    answer("all", 1, [event("a"), event("b")]);
    const r = await run({ limit: 1 });
    expect(r).toMatchObject({ complete: false });
    expect(ids(r)).toEqual(["a"]);
  });

  test("the first search failing is the command's failure", async () => {
    refuse("all", 1, 5, { kind: "network", message: "refused (HTTP 429)", blocked: "planted" });
    const f = await failure(run());
    expect([f.kind, f.message]).toEqual(["network", "Eventbrite did not answer: refused (HTTP 429)"]);
    refuse("all", 1, 3, { kind: "drift", message: "changed" });
    expect((await failure(run())).kind).toBe("bug");
  });

  test("a missing program says where to get it", async () => {
    process.env.EVENTBRITE_BIN = join(home.dir, "none");
    const f = await failure(run());
    expect([f.kind, f.message.includes("hoaj/eventbrite-plugin")]).toEqual(["input", true]);
  });
});
