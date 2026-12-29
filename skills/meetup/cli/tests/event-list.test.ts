import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import eventList, { PAUSE } from "../src/commands/event-list";
import { failure, tempHome } from "./helpers";

// The program is a fake: a script that prints the file the test wrote for the day and the cursor it was asked.
const DAY = 86_400_000;
const day = (n: number) => new Date(Date.now() + n * DAY).toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
const venue = (o: object = {}) => ({ name: "Planted Bar", fullAddress: "Plantevej 1, 2200 København, Denmark", city: "København", postalCode: "2200", latitude: 55.6, longitude: 12.5, ...o });
/** 18:00 UTC on day n is 19:00 in Copenhagen in winter and 20:00 in summer: the test reads the clock the same way. */
const at = (n: number, h = 18) => new Date(`${day(n)}T${String(h).padStart(2, "0")}:00:00Z`).toISOString();
const clock = (iso: string) => new Date(iso).toLocaleTimeString("sv-SE", { timeZone: "Europe/Copenhagen", hour: "2-digit", minute: "2-digit" });
const event = (id: string, o: object = {}) => ({
  id, url: `https://www.meetup.com/planted/events/${id}/`, name: `Planted ${id}`, description: `About ${id}.`, start: "ignored", end: null, startUtc: at(1), endUtc: at(1, 20), timezone: "Europe/Copenhagen",
  locationType: "offline", status: "active", venue: venue(), group: { id: "1", name: "Planted Group", urlname: "planted", url: "https://www.meetup.com/planted", isPrivate: false, category: "Social Activities" },
  hosts: [], topics: ["Board Games"], isFree: true, priceMin: 0, priceMax: 0, currency: null, guestCount: 3, waitlistCount: 0, capacity: null, rsvpsClosed: false, ...o,
});

let home: ReturnType<typeof tempHome>;
const saved = { ...process.env };
const pause = PAUSE.ms;

beforeEach(() => {
  home = tempHome();
  PAUSE.ms = 0;
  const bin = join(home.dir, "bin");
  // the file is <from>-<cursor or 1>; a day with none answers no events
  writeFileSync(
    bin,
    `#!/bin/sh\necho "$*" >> ${home.dir}/calls\nfrom=; cursor=1; prev=\nfor a; do case "$prev" in --from) from=$a;; --cursor) cursor=$a;; esac; prev=$a; done\nf=${home.dir}/$from-$cursor\n[ -f "$f" ] || { echo '{"events":[],"nextCursor":null}'; exit 0; }\ncat "$f"\nexit $(cat "$f.exit" 2>/dev/null || echo 0)\n`,
  );
  chmodSync(bin, 0o755);
  process.env = { PATH: saved.PATH, HOME: home.dir, SITE_CLI_HOME: join(home.dir, "state"), MEETUP_BIN: bin };
});
afterEach(() => {
  process.env = { ...saved };
  PAUSE.ms = pause;
  home.cleanup();
});
const answer = (n: number, events: object[], nextCursor: string | null = null, cursor = "1") =>
  writeFileSync(join(home.dir, `${day(n)}-${cursor}`), JSON.stringify({ place: {}, category: null, events, nextCursor }));
const refuse = (n: number, exit: number, error: object) => {
  writeFileSync(join(home.dir, `${day(n)}-1`), JSON.stringify({ error }));
  writeFileSync(join(home.dir, `${day(n)}-1.exit`), String(exit));
};
const calls = () => (existsSync(join(home.dir, "calls")) ? readFileSync(join(home.dir, "calls"), "utf8").trim().split("\n") : []);
const run = async (args: object = {}) => (await eventList.run((eventList.args as any).parse({ from: day(1), to: day(14), ...args }), { note: () => {} } as never)) as any;
const ids = (r: any) => r.events.map((e: any) => e.id);

describe("event list", () => {
  test("a row in Copenhagen's clock, from a search of each day", async () => {
    answer(3, [event("a", { startUtc: at(3), endUtc: at(3, 20) })]);
    const r = await run({ to: day(3) });
    expect(r).toEqual({
      complete: true,
      events: [
        {
          id: "a", title: "Planted a", date: day(3), time: clock(at(3)), endTime: clock(at(3, 20)), venue: "Planted Bar", address: "Plantevej 1, 2200 København", point: { lat: 55.6, lng: 12.5 }, area: "kbh",
          priceText: "No Meetup fee", priceDKK: null, free: null, soldOut: null, cancelled: false, url: "https://www.meetup.com/planted/events/a/", ticketUrl: "https://www.meetup.com/planted/events/a/",
          description: "About a.", categories: ["Social Activities", "Board Games"], group: "Planted Group",
        },
      ],
    });
    expect((eventList.output as any).safeParse(r).success).toBe(true);
    expect(calls()).toEqual([1, 2, 3].map((n) => `event search --city Copenhagen --country dk --type physical --sort date --from ${day(n)} --to ${day(n)}`));
  });

  test("--city: Aarhus is its own place; Svendborg is refused", async () => {
    expect((eventList.args as any).safeParse({ city: "svendborg" }).success).toBe(false);
    answer(1, [event("a", { venue: venue({ fullAddress: "Plantevej 2, 8000 Aarhus C, Denmark", city: "Aarhus C", postalCode: "8000" }) }), event("b")]);
    const r = await run({ city: "aarhus", to: day(1) });
    expect(r.events.map((e: any) => [e.id, e.area])).toEqual([["a", "aarhus"]]);
    expect(calls()[0]).toContain("--city Aarhus --country dk");
  });

  test("the postcode decides, also from the address when Meetup's field is a placeholder; then the town without its district", async () => {
    answer(1, [
      event("in"),
      event("placeholder", { venue: venue({ postalCode: "meetup1", fullAddress: "Plantevej 3, 1552 København V" }) }),
      event("out", { venue: venue({ postalCode: "2830", fullAddress: "Plantevej 4, 2830 Sorgenfri, Denmark", city: "Sorgenfri" }) }),
      event("town", { venue: venue({ postalCode: null, fullAddress: "Plantevej 5", city: "Copenhagen K" }) }),
      event("away", { venue: venue({ postalCode: null, fullAddress: "Plantevej 6", city: "Roskilde" }) }),
    ]);
    expect(ids(await run({ to: day(1) }))).toEqual(["in", "placeholder", "town"]);
  });

  test("left out: online, no point, a private group's, a place sent by email; cancelled unless asked", async () => {
    answer(1, [
      event("ok"),
      event("online", { locationType: "online" }),
      event("nopoint", { venue: venue({ latitude: null, longitude: null }) }),
      event("novenue", { venue: null }),
      event("private", { group: { name: "Planted Group", isPrivate: true, category: null } }),
      event("email", { venue: venue({ name: "A planted home (address shared by email after booking)", fullAddress: "Copenhagen", postalCode: null, city: "Copenhagen" }) }),
      event("url", { venue: venue({ fullAddress: "https://planted.example/copenhagen", postalCode: "meetup1", city: "Copenhagen" }) }),
      event("cancelled", { status: "cancelled" }),
    ]);
    expect(ids(await run({ to: day(1) }))).toEqual(["ok"]);
    const r = await run({ to: day(1), includeCancelled: true });
    expect(r.events.find((e: any) => e.id === "cancelled")).toMatchObject({ cancelled: true });
  });

  test("a DKK fee is the price, others are not; full or closed is sold out; a long end is dropped", async () => {
    answer(1, [
      event("dkk", { isFree: false, priceMin: 50, currency: "DKK" }),
      event("usd", { isFree: false, priceMin: 1, currency: "USD" }),
      event("full", { capacity: 10, guestCount: 10 }),
      event("closed", { rsvpsClosed: true }),
      event("long", { endUtc: at(3) }),
    ]);
    const r = await run({ to: day(1) });
    const by = Object.fromEntries(r.events.map((e: any) => [e.id, e]));
    expect([by.dkk.priceDKK, by.usd.priceDKK, by.dkk.free]).toEqual([50, null, null]);
    // no fee is a hint in the price's words, never free; a fee in any currency is no such hint
    expect([by.full.priceText, by.full.free, by.dkk.priceText, by.usd.priceText]).toEqual(["No Meetup fee", null, null, null]);
    expect([by.full.soldOut, by.closed.soldOut, by.dkk.soldOut]).toEqual([true, true, null]);
    expect(by.long.endTime).toBeNull();
  });

  test("follows the next page of a day; an event on two pages is one row", async () => {
    answer(1, [event("a")], "c2");
    answer(1, [event("a"), event("b")], null, "c2");
    const r = await run({ to: day(1) });
    expect(ids(r)).toEqual(["a", "b"]);
    expect(calls()[1]).toContain("--cursor c2");
  });

  test("complete is false when the period takes in today, a later day fails, or the limit cuts", async () => {
    expect((await run({ from: day(0), to: day(0) })).complete).toBe(false);
    answer(1, [event("a")]);
    refuse(2, 5, { kind: "network", message: "Meetup did not answer" });
    const r = await run({ to: day(3) });
    expect([r.complete, ids(r)]).toEqual([false, ["a"]]);
    answer(1, [event("a"), event("b")]);
    expect((await run({ to: day(1), limit: 1 })).complete).toBe(false);
  });

  test("the first search failing fails the run, blocked kept", async () => {
    refuse(1, 5, { kind: "network", message: "refused", blocked: "challenge" });
    expect(await failure(run({ to: day(1) }))).toMatchObject({ kind: "network", details: { blocked: "challenge" } });
  });

  test("another shape is a bug: the pinned program and the skill disagree", async () => {
    writeFileSync(join(home.dir, `${day(1)}-1`), JSON.stringify({ events: [{ id: 1 }] }));
    expect(await failure(run({ to: day(1) }))).toMatchObject({ kind: "bug" });
  });

  test("--to before --from is refused", async () => {
    expect(await failure(run({ from: day(2), to: day(1) }))).toMatchObject({ kind: "input" });
  });
});
