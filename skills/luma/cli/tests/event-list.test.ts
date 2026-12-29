import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import eventList from "../src/commands/event-list";
import { candidates, copenhagen, isInside, placeOf, postcodeOf, priceOf, statusOf } from "../src/lib/events";
import { failure, tempHome } from "./helpers";

// The program is a fake: a script that prints the file the test wrote for the command, the calendar or event and the page.
let home: ReturnType<typeof tempHome>;
const saved = { ...process.env };
beforeEach(() => {
  home = tempHome();
  const d = home.dir;
  const bin = join(d, "bin");
  writeFileSync(
    bin,
    `#!/bin/sh
echo "$*" >> ${d}/calls
kind="$1-$2"; shift 2
id=""; cursor="0"
while [ $# -gt 0 ]; do case "$1" in --id) id="$2"; shift;; --cursor) cursor="$2"; shift;; esac; shift; done
case "$kind" in event-search) f="${d}/search-$cursor";; calendar-events) f="${d}/cal-$id-$cursor";; *) f="${d}/show-$id";; esac
[ -f "$f" ] || f="${d}/empty"
cat "$f"
exit $(cat "$f.exit" 2>/dev/null || echo 0)
`,
  );
  chmodSync(bin, 0o755);
  writeFileSync(join(d, "empty"), JSON.stringify(list([])));
  process.env = { PATH: saved.PATH, HOME: d, SITE_CLI_HOME: join(d, "state"), LUMA_BIN: bin };
});
afterEach(() => {
  process.env = { ...saved };
  home.cleanup();
});

type E = {
  id?: string; name?: string; start?: string; end?: string | null; online?: boolean; place?: string; full?: string | null; country?: string;
  free?: boolean | null; min?: number | null; max?: number | null; currency?: string | null; registration?: string; visibility?: string; external?: boolean;
};
// An event as the luma program prints it.
const event = (e: E = {}) => {
  const id = e.id ?? "1";
  const free = e.free === undefined ? true : e.free;
  return {
    id: `evt-${id}`, slug: `planted${id}`, external: e.external ?? false, url: `https://luma.com/planted${id}`, name: e.name ?? "Planted Runners",
    start: "2030-12-24T07:00:00", end: null, startUtc: e.start ?? "2030-12-24T06:00:00.000Z", endUtc: e.end === undefined ? "2030-12-24T07:00:00.000Z" : e.end, timezone: "Europe/Copenhagen",
    locationType: e.online ? "online" : "offline", visibility: e.visibility ?? "public",
    venue: e.online
      ? null
      : {
          name: e.place ?? "Planted Bageri", fullAddress: e.full === undefined ? "Planted Bageri, Vesterbrogade 196, 1800 Frederiksberg, Denmark" : e.full, shortAddress: null, city: "Frederiksberg",
          region: null, country: "Denmark", countryCode: e.country ?? "DK", latitude: 55.67, longitude: 12.53, googlePlaceId: null,
        },
    calendar: null, hosts: [], featuredGuests: [], isFree: free, priceMin: e.min === undefined ? (free ? 0 : null) : e.min, priceMax: e.max === undefined ? (free ? 0 : null) : e.max,
    currency: e.currency ?? null, spotsRemaining: null, nearCapacity: null, requireApproval: false, registration: e.registration ?? "open", waitlist: false, guestCount: 3, ticketCount: 3, coverUrl: null,
  };
};
type Ev = ReturnType<typeof event>;
const list = (events: unknown[], nextCursor: string | null = null) => ({ events, nextCursor });
const ticket = (o: object = {}) => ({ id: "ttype-x", name: "Standard", description: null, price: 0, minPrice: null, currency: null, flexible: false, requireApproval: false, spotsRemaining: null, available: true, membersOnly: false, ...o });
type D = { text?: string; categories?: string[]; soldOut?: boolean; tickets?: object[] };
// The event's page as `event show` prints it.
const detail = (e: Ev, d: D = {}) => ({
  ...e, description: d.text ?? "Vi løber 5 km\n\nMorgenmad 60 kr.", categories: d.categories ?? ["Running"], soldOut: d.soldOut ?? false, hasAvailableTickets: true,
  ticketTypes: d.tickets ?? [ticket()], registrationQuestions: [], refundPolicy: null, locale: "en",
});

type Site = { search?: unknown[]; calendars?: Record<string, unknown[]>; details?: Record<string, D>; files?: Record<string, [unknown, number]> };
const write = (name: string, body: unknown, exit?: number) => {
  writeFileSync(join(home.dir, name), typeof body === "string" ? body : JSON.stringify(body));
  if (exit !== undefined) writeFileSync(join(home.dir, `${name}.exit`), String(exit));
};
const run = async (s: Site, args: Record<string, unknown>) => {
  // each run answers from its own pages only
  for (const f of readdirSync(home.dir)) if (/^(search|cal|show)-/.test(f)) rmSync(join(home.dir, f));
  const pages: [string, unknown][] = (s.search ?? []).map((p, n) => [`search-${n}`, p]);
  for (const [id, cal] of Object.entries(s.calendars ?? {})) cal.forEach((p, n) => pages.push([`cal-${id}-${n}`, p]));
  for (const [name, p] of pages) {
    write(name, p);
    for (const e of (p as { events: Ev[] }).events ?? []) if (!e.external) write(`show-${e.id}`, detail(e, s.details?.[e.id.slice(4)]));
  }
  for (const [name, [body, exit]] of Object.entries(s.files ?? {})) write(name, body, exit);
  return (await eventList.run((eventList.args as any).parse(args), { note: () => {} } as never)) as any;
};
const calls = () => (existsSync(join(home.dir, "calls")) ? readFileSync(join(home.dir, "calls"), "utf8").trim().split("\n") : []);
const PERIOD = { from: "2030-12-01", to: "2030-12-31" };
const KANI = "cal-b85oWKGMhn8kPzc";

describe("event list", () => {
  test("reads an event and its page into a row: Luma's search near Copenhagen, then each calendar, then the event", async () => {
    const out = await run({ search: [list([event()])] }, PERIOD);
    expect(calls()).toEqual([
      "event search --city copenhagen --from 2030-12-01 --to 2030-12-31",
      "calendar events --id cal-b85oWKGMhn8kPzc",
      "calendar events --id cal-pem3s3a3N2qdjDJ",
      "calendar events --id cal-YL5ucbimhmz6nn0",
      "calendar events --id cal-hOZyzYzlFUNlYh2",
      "event show --id evt-1",
    ]);
    expect(out).toMatchObject({ total: 1, complete: true, unreadable: 0 });
    expect(out.events).toEqual([
      {
        id: "evt-1",
        title: "Planted Runners",
        date: "2030-12-24",
        time: "07:00",
        endTime: "08:00",
        venue: "Planted Bageri",
        address: "Vesterbrogade 196, 1800 Frederiksberg",
        point: { lat: 55.67, lng: 12.53 },
        area: "kbh",
        priceDKK: 0,
        free: true,
        priceText: "Gratis",
        soldOut: null,
        cancelled: false,
        categories: ["Running"],
        url: "https://luma.com/planted1",
        ticketUrl: "https://luma.com/planted1",
        description: "Vi løber 5 km Morgenmad 60 kr.",
      },
    ]);
    expect((eventList.output as any).safeParse(out).success).toBe(true);
  });

  test("two events on one day are two rows, soonest first; one in two lists is one row; only the period's", async () => {
    const late = event({ id: "2", start: "2030-12-24T17:00:00.000Z", end: "2030-12-24T19:00:00.000Z" });
    const out = await run({ search: [list([late, event({ id: "3", start: "2031-01-02T17:00:00.000Z" })])], calendars: { [KANI]: [list([event(), late])] } }, PERIOD);
    expect(out.events.map((e: any) => [e.id, e.date, e.time])).toEqual([["evt-1", "2030-12-24", "07:00"], ["evt-2", "2030-12-24", "18:00"]]);
  });

  test("Copenhagen clock time in summer, past midnight, and an event of several days", async () => {
    const body = [event({ id: "1", start: "2030-06-30T22:30:00.000Z", end: "2030-07-01T01:00:00.000Z" }), event({ id: "2", start: "2030-07-02T20:00:00.000Z", end: "2030-07-05T20:00:00.000Z" })];
    const out = await run({ search: [list(body)] }, { from: "2030-07-01", to: "2030-07-31" });
    expect(out.events.map((e: any) => [e.date, e.time, e.endTime])).toEqual([["2030-07-01", "00:30", "03:00"], ["2030-07-02", "22:00", null]]);
  });

  test("a paid ticket, sold out, pay what you like, and a cancelled event only with --include-cancelled", async () => {
    const paid = event({ id: "1", name: "Rooftop Party", free: false, min: 1499, max: 2000, currency: "DKK", registration: "sold-out" });
    const off = event({ id: "2", name: "CANCELLED: Quiz Night" });
    const out = await run({ search: [list([paid, off])] }, PERIOD);
    expect(out.events).toHaveLength(1);
    expect(out.events[0]).toMatchObject({ title: "Rooftop Party", priceDKK: 1499, free: false, priceText: "1.499-2.000 kr.", soldOut: true });
    expect((await run({ search: [list([paid, off])] }, { ...PERIOD, includeCancelled: true })).events[1]).toMatchObject({ title: "Quiz Night", cancelled: true });
    // the event's own page may say sold out when the list does not
    expect((await run({ search: [list([event()])], details: { "1": { soldOut: true } } }, PERIOD)).events[0].soldOut).toBe(true);
    // a ticket where the guest pays what they like from its price
    const what = event({ id: "3", free: false, min: 50, max: 50, currency: "DKK" });
    expect((await run({ search: [list([what])], details: { "3": { tickets: [ticket({ price: 50, flexible: true })] } } }, PERIOD)).events[0]).toMatchObject({ priceDKK: 50, priceText: "Fra 50 kr. (betal hvad du vil)" });
  });

  test("online events, events outside the two kommuner and events only for members are left out", async () => {
    const body = [
      event({ id: "1", online: true }),
      event({ id: "2", full: "Café, Gorch-Fock-Wall 4, 20354 Hamburg, Germany", country: "DE" }),
      event({ id: "3", full: "Kastrup Strand, Amager Strandvej 301, 2770 Kastrup, Denmark" }),
      event({ id: "4", full: "Planted, Strandvejen 1, 2900 Hellerup, Denmark" }),
      event({ id: "5", full: null }),
      event({ id: "6", full: "Zoku Copenhagen, Amagerfælledvej 108, 2300 København, Denmark", place: "Zoku Copenhagen" }),
      event({ id: "7", full: "Valby, Toftegårds Plads 1, 2500 Valby, Denmark" }),
      event({ id: "8" }),
      event({ id: "9" }),
      event({ id: "10" }),
    ];
    const restricted = ticket({ membersOnly: true });
    const details = { "8": { tickets: [restricted] }, "9": { tickets: [restricted, ticket()] }, "10": { tickets: [restricted, ticket({ available: false })] } };
    const out = await run({ search: [list(body)], details }, PERIOD);
    // 10: its ticket for all is gone, so only the members' is left
    expect(out.events.map((e: any) => e.id)).toEqual(["evt-6", "evt-7", "evt-9"]);
    expect(out.events[0]).toMatchObject({ venue: "Zoku Copenhagen", address: "Amagerfælledvej 108, 2300 København" });
    expect(out).toMatchObject({ total: 3, complete: true });
    // the list's price may be the members' ticket
    expect(out.events[2]).toMatchObject({ priceDKK: null, free: null, priceText: null });
    // no event page is asked for an event that is out anyway
    expect(calls().filter((c) => c.startsWith("event show")).map((c) => c.split(" ").at(-1))).toEqual(["evt-10", "evt-6", "evt-7", "evt-8", "evt-9"]);
  });

  test("a calendar's links to events on other sites and members-only events are no rows, and their pages are not asked for", async () => {
    const external = { ...event({ id: "x" }), id: "https://www.eventbrite.com/e/planted-1", slug: null, external: true, url: "https://www.eventbrite.com/e/planted-1", locationType: null, isFree: null, priceMin: null, priceMax: null };
    const hidden = event({ id: "2", visibility: "members-only" });
    const out = await run({ calendars: { [KANI]: [list([external, hidden, event()])] } }, PERIOD);
    expect(out).toMatchObject({ total: 1, unreadable: 0, complete: true });
    expect(calls().filter((c) => c.startsWith("event show"))).toEqual(["event show --id evt-1"]);
  });

  test("--city: Copenhagen's lists unless asked, each row's area; a city Luma has nothing for is refused", async () => {
    const there = event({ id: "2", full: "Planted Havn, Plantevej 1, 5700 Svendborg, Denmark" });
    const out = await run({ search: [list([event(), there])] }, { ...PERIOD, city: "kbh" });
    expect(out.events.map((e: any) => [e.id, e.area])).toEqual([["evt-1", "kbh"]]);
    expect((eventList.args as any).safeParse({ city: "svendborg" }).success).toBe(false);
    // the postcodes are the city's
    expect(candidates([event(), there] as never, { ...PERIOD, today: "2030-12-01", city: "svendborg", includeCancelled: false }).rows.map((r) => [r.id, r.area])).toEqual([["evt-2", "svendborg"]]);
  });

  test("--query searches the title and the text", async () => {
    const out = await run({ search: [list([event({ id: "1", name: "A" }), event({ id: "2", name: "B" })])], details: { "2": { text: "Pub quiz på Nørrebro" } } }, { ...PERIOD, query: "NØRREBRO quiz" });
    expect(out.events.map((e: any) => e.title)).toEqual(["B"]);
  });

  test("pages are followed to the end of the period, and no further", async () => {
    const pages = [list([event({ id: "1" })], "1"), list([event({ id: "2", start: "2030-12-28T06:00:00.000Z" })], "2"), list([event({ id: "3", start: "2031-01-05T06:00:00.000Z" })], "3")];
    const out = await run({ calendars: { [KANI]: pages } }, PERIOD);
    expect(out).toMatchObject({ total: 2, complete: true });
    expect(calls().filter((c) => c.includes(KANI))).toEqual([`calendar events --id ${KANI}`, `calendar events --id ${KANI} --cursor 1`, `calendar events --id ${KANI} --cursor 2`]);
  });

  test("not complete: paging that stops early, an event of the period that cannot be read, the limit, a period with today in it", async () => {
    const endless = Array.from({ length: 5 }, (_, n) => list([event({ id: `${n + 1}`, start: `2030-12-0${n + 1}T06:00:00.000Z` })], `${n + 1}`));
    expect(await run({ calendars: { [KANI]: endless } }, PERIOD)).toMatchObject({ total: 4, complete: false });
    expect(await run({ search: [list([event(), event({ id: "2", name: " " })])] }, PERIOD)).toMatchObject({ total: 1, unreadable: 1, complete: false });
    expect(await run({ search: [list([event(), event({ id: "2", start: "snart" })])] }, PERIOD)).toMatchObject({ unreadable: 1, complete: false });
    expect(await run({ search: [list([event(), event({ id: "2", name: " ", start: "2031-02-01T06:00:00.000Z" })])] }, PERIOD)).toMatchObject({ unreadable: 0, complete: true });
    const before = calls().length;
    expect(await run({ search: [list([event(), event({ id: "2" })])] }, { ...PERIOD, limit: 1 })).toMatchObject({ total: 2, complete: false });
    expect(calls().slice(before).filter((c) => c.startsWith("event show"))).toHaveLength(1);
    expect(await run({ search: [list([event()])] }, { to: "2030-12-31" })).toMatchObject({ total: 1, complete: false });
  });

  test("empty lists are an empty list; the program missing, failing or answering in another shape is a failure", async () => {
    expect(await run({}, PERIOD)).toMatchObject({ events: [], complete: true });
    const answer = (body: unknown, exit: number) => run({ files: { "search-0": [body, exit] } }, PERIOD);
    expect((await failure(answer({ error: { kind: "network", message: "Luma did not answer (HTTP 503)", blocked: "challenge" } }, 5))).details).toMatchObject({ blocked: "challenge" });
    expect((await failure(answer({ error: { kind: "drift", message: "GET /discover/get-paginated-events changed" } }, 3))).kind).toBe("bug");
    expect((await failure(answer({ places: [] }, 0))).message).toContain("another shape");
    expect((await failure(answer("not json", 0))).kind).toBe("bug");
    process.env.LUMA_BIN = join(home.dir, "none");
    const f = await failure(run({}, PERIOD));
    expect([f.kind, f.message.includes("hoaj/luma-plugin")]).toEqual(["input", true]);
  });

  test("bad input fails before any call", async () => {
    expect((eventList.args as any).safeParse({ from: "2030-02-30" }).success).toBe(false);
    expect((await failure(run({}, { from: "2030-12-02", to: "2030-12-01" }))).kind).toBe("input");
    expect(calls()).toEqual([]);
  });
});

describe("helpers", () => {
  const p = (o: object) => ({ isFree: null, priceMin: null, priceMax: null, currency: null, ...o });
  test("a price: free to register is free; a range; another currency gives no amount", () => {
    expect(priceOf(p({ isFree: true, priceMin: 0, priceMax: 0 }))).toEqual({ priceDKK: 0, free: true, priceText: "Gratis" });
    expect(priceOf(p({ isFree: false, priceMin: 50, priceMax: 50, currency: "DKK" }), true)).toEqual({ priceDKK: 50, free: false, priceText: "Fra 50 kr. (betal hvad du vil)" });
    expect(priceOf(p({ isFree: false, priceMin: 5, priceMax: 5, currency: "EUR" }))).toEqual({ priceDKK: null, free: false, priceText: "5 EUR" });
    expect(priceOf(p({ isFree: true, priceMin: 0, priceMax: 300, currency: "DKK" }))).toEqual({ priceDKK: 0, free: true, priceText: "Gratis eller op til 300 kr." });
    expect(priceOf(p({}))).toEqual({ priceDKK: null, free: null, priceText: null });
  });

  test("a place the host typed by hand, and one that is a street address", () => {
    const v = (o: object) => ({ name: null, fullAddress: null, countryCode: null, latitude: null, longitude: null, ...o });
    const typed = { locationType: "offline", venue: v({ name: "108 Amagerfælledvej, 2300 København" }) };
    expect(isInside(typed, "kbh")).toBe(true);
    expect(placeOf(typed)).toEqual({ venue: "108 Amagerfælledvej", address: "108 Amagerfælledvej, 2300 København", point: null });
    expect(isInside({ ...typed, venue: v({ name: "Strandvejen 1, 2900 Hellerup" }) }, "kbh")).toBe(false);
    const street = { venue: v({ name: "Amagerfælledvej 108", fullAddress: "Amagerfælledvej 108, 2300 København, Denmark", countryCode: "DK" }) };
    expect(placeOf(street)).toEqual({ venue: "Amagerfælledvej 108", address: "Amagerfælledvej 108, 2300 København", point: null });
  });

  test("postcodes, clock times and status words", () => {
    expect(postcodeOf("Kani, Vesterbrogade 196, 1800 Frederiksberg, Denmark")).toBe(1800);
    expect(postcodeOf("Hus 1200, Planted Vej 3, 2770 Kastrup")).toBe(2770);
    expect(postcodeOf("Fælledparken")).toBe(null);
    expect(copenhagen("2030-12-24T06:00:00.000Z")).toEqual({ date: "2030-12-24", time: "07:00" });
    expect(copenhagen("2030-12-31T23:30:00.000Z")).toEqual({ date: "2031-01-01", time: "00:30" });
    expect(copenhagen("snart")).toBe(null);
    expect(statusOf("Quiz Night (aflyst)")).toEqual({ title: "Quiz Night", cancelled: true });
    expect(statusOf("[Cancelled] Run club")).toEqual({ title: "Run club", cancelled: true });
    expect(statusOf("Cancellation party")).toEqual({ title: "Cancellation party", cancelled: false });
  });
});
