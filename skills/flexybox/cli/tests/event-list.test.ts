import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { dateTime } from "../src/lib/events";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => (home = tempHome()));
afterEach(() => home.cleanup());

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json; charset=utf-8" } });

const NORDHAVN = "82c2fb25-fdc7-4479-990a-415212eb0fc4";
type C = { id?: string; start?: string; end?: string; name?: string; description?: string | null; count?: number; max?: number; cancelled?: boolean; blocked?: boolean; price?: number | null; department?: string; store?: string | null };
// A class in the studio's schedule, as captured.
const cls = (c: C = {}) => ({
  Id: c.id ?? "c1",
  ClassTypeId: "t1",
  ClassTypeName: c.name ?? "  Relax   saunagus ",
  ClassTypeDescription: c.description ?? null,
  StartTime: c.start ?? "2030-12-22T18:00:00",
  EndTime: c.end ?? "2030-12-22T19:00:00",
  StartTimeOffset: `${c.start ?? "2030-12-22T18:00:00"}+01:00`,
  MemberCount: c.count ?? 3,
  MemberMax: c.max ?? 24,
  WaitingListMax: 100,
  InstructorName: "A gus master",
  LocationName: "Sauna House Nordhavn, Sauna 3",
  Address: "Dunkerquegade 31",
  IsCanceled: c.cancelled ?? false,
  IsBlocked: c.blocked ?? false,
  DepartmentId: c.department ?? NORDHAVN,
  ProductPrice: c.price === undefined ? 265 : c.price,
  BookingPrice: null,
  StoreUrl: c.store === undefined ? `https://store.flexybox.com/app/saunahouse/class-bookings?classId=${c.id ?? "c1"}&overlayMode=center` : c.store,
});

const run = async (classes: unknown, args: Record<string, unknown>) => {
  const f = fakeFetch(() => json(Array.isArray(classes) ? { Classes: classes } : classes));
  const c = new Client(site, makeDeps(f.fetch, home.dir).deps, { confirm: false });
  const out = (await eventList.run((eventList.args as any).parse(args), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} })) as any;
  return { out, calls: f.calls };
};
const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    if (e instanceof Failure) return e;
    throw e;
  }
  throw new Error("expected a Failure");
};
const PERIOD = { from: "2030-12-01", to: "2030-12-31" };

describe("event list", () => {
  test("reads a class into a row: the studio's schedule for the whole period, in its own time", async () => {
    const { out, calls } = await run([cls()], PERIOD);
    expect(calls.map((c) => [c.method, c.url])).toEqual([
      ["GET", "https://flexybox-proxy.azurewebsites.net/api/Local/saunahouse/v1/classes?StartTime=2030-12-01T00%3A00%3A00&EndTime=2030-12-31T23%3A59%3A59"],
    ]);
    expect(calls[0]!.headers["user-agent"]).toBe("hvaskerder (+https://github.com/hoaj/hvaskerder)");
    expect(out).toMatchObject({ source: "Flexybox (the booking of Sauna House)", total: 1, complete: true, unreadable: 0 });
    expect(out.events).toEqual([
      {
        id: "saunahouse-c1",
        title: "Relax saunagus",
        date: "2030-12-22",
        time: "18:00",
        endTime: "19:00",
        venue: "Sauna House",
        address: "Dunkerquegade 31, 2150 Nordhavn",
        area: "kbh",
        priceDKK: 265,
        free: false,
        priceText: "265 kr.",
        soldOut: null,
        cancelled: false,
        url: "https://saunahouse.dk/saunagus",
        ticketUrl: "https://store.flexybox.com/app/saunahouse/class-bookings?classId=c1&overlayMode=center",
        description: null,
      },
    ]);
  });

  test("two sessions on one day are two rows, soonest first, only the period's", async () => {
    const { out } = await run([cls({ id: "b", start: "2030-12-22T20:00:00" }), cls({ id: "a" }), cls({ id: "c", start: "2031-01-02T18:00:00" })], PERIOD);
    expect(out.events.map((e: any) => [e.id, e.time])).toEqual([
      ["saunahouse-a", "18:00"],
      ["saunahouse-b", "20:00"],
    ]);
  });

  test("sold out when every seat is booked, also when it is overbooked; a cancelled session only with --include-cancelled", async () => {
    const body = [cls({ id: "1", count: 24 }), cls({ id: "2", count: 27 }), cls({ id: "3", cancelled: true })];
    expect((await run(body, PERIOD)).out.events.map((e: any) => [e.id, e.soldOut])).toEqual([
      ["saunahouse-1", true],
      ["saunahouse-2", true],
    ]);
    expect((await run(body, { ...PERIOD, includeCancelled: true })).out.events[2]).toMatchObject({ id: "saunahouse-3", cancelled: true, soldOut: null });
  });

  test("no row for a private event, what only members book, or the studio's house in another city", async () => {
    const classes = [
      cls({ id: "1", name: "Privat event", blocked: true, price: 6000 }),
      cls({ id: "2", name: "Dóttir Divine Yoga for medlemmer", price: null }),
      cls({ id: "3", name: "Dóttir The Afterglow – Divine Yin, exclusive for Sauna House members", price: 150 }),
      cls({ id: "4", name: "Run + Recovergus - gratis for medlemmer", price: null }),
      cls({ id: "5", name: "Nytårskur", price: 0 }),
      cls({ id: "6", department: "4af273d7-53b1-49a8-afff-b479097ebae6" }),
      cls({ id: "7", name: "Herbal ritual gus" }),
    ];
    expect((await run(classes, PERIOD)).out.events.map((e: any) => e.id)).toEqual(["saunahouse-7"]);
  });

  test("--city aarhus gives the studio's house there", async () => {
    const { out } = await run([cls({ id: "1" }), cls({ id: "2", department: "4af273d7-53b1-49a8-afff-b479097ebae6" })], { ...PERIOD, city: "aarhus" });
    expect(out.events).toHaveLength(1);
    expect(out.events[0]).toMatchObject({ id: "saunahouse-2", venue: "Sauna House Aarhus Ø", address: "Helga Pedersens Gade 37, 8000 Aarhus C", area: "aarhus" });
  });

  test("the booking page when the class has no shop link; the type's text as description", async () => {
    const { out } = await run([cls({ store: null, description: " Tre runder\n med is. " })], PERIOD);
    expect(out.events[0]).toMatchObject({ ticketUrl: "https://profile.flexybox.com/saunahouse/classes-new", description: "Tre runder med is." });
  });

  test("complete: false when the period takes in today, a class cannot be read, or --limit cuts the list", async () => {
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
    expect((await run([], { from: today })).out.complete).toBe(false);
    const unreadable = await run([cls(), cls({ id: "x", start: "soon" })], PERIOD);
    expect(unreadable.out).toMatchObject({ complete: false, unreadable: 1, total: 1 });
    // a class of the studio's house in another city says nothing about this one, read or not
    expect((await run([cls(), cls({ id: "y", start: "soon", department: "4af273d7-53b1-49a8-afff-b479097ebae6" })], PERIOD)).out).toMatchObject({ complete: true, unreadable: 0 });
    const cut = await run([cls({ id: "1" }), cls({ id: "2" })], { ...PERIOD, limit: 1 });
    expect(cut.out).toMatchObject({ complete: false, total: 2 });
    expect(cut.out.events).toHaveLength(1);
  });

  test("--query matches all words in the title or text, accents ignored", async () => {
    const { out } = await run([cls({ id: "1", name: "Nytårsgus" }), cls({ id: "2" })], { ...PERIOD, query: "NYTARS" });
    expect(out.events.map((e: any) => e.id)).toEqual(["saunahouse-1"]);
  });

  test("an answer without classes is Drift, an empty one is not", async () => {
    expect((await run([], PERIOD)).out).toMatchObject({ total: 0, complete: true });
    expect((await failure(run({ Klasser: [] }, PERIOD))).kind).toBe("drift");
    expect((await failure(run([cls({ start: "kl. 18" })], PERIOD))).kind).toBe("drift");
  });

  test("--to before --from is an input error", async () => {
    expect((await failure(run([], { from: "2030-12-02", to: "2030-12-01" }))).kind).toBe("input");
  });

  test("dateTime reads the studio's local start", () => {
    expect(dateTime("2030-12-22T09:05:00")).toEqual({ date: "2030-12-22", time: "09:05" });
    expect(dateTime("2030-02-30T09:05:00")).toBeNull();
    expect(dateTime(null)).toBeNull();
  });
});
