import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { dateTime, plain, timing } from "../src/lib/events";
import site from "../src/site";
import { fakeFetch, json, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => {
  home = tempHome();
  timing.pauseMs = 0;
});
afterEach(() => home.cleanup());

const API = "https://api.bookspot.io/api/guest/v3";
// A product as captured; values planted.
const product = (id: number, da: string | null, over: Record<string, unknown> = {}) => ({
  id,
  name: `GUS_${id}`,
  displayName: da === null ? null : { da, en: "In English" },
  description: { da: "Tre runder 🔥\n\n**med** is.", en: "Three rounds" },
  prices: [{ priceCategory: { id: 1 }, price: 160, originalPrice: 160 }],
  durations: [{ id: 6376, lengthInSeconds: 4500 }],
  minimumQuantityPerStartTime: 1,
  waitlistEnabled: true,
  ...over,
});
type Start = [productId: number, startDateTime: string, availability?: number];
type Day = { starts?: Start[]; soldOut?: Record<string, Record<string, string[]>> };
const dayOf = ({ starts = [], soldOut }: Day) => ({
  data: {
    products: [...new Set(starts.map(([id]) => id))].map((id) => ({
      rentalProductId: id,
      availabilities: starts.filter((s) => s[0] === id).map(([, startDateTime, availability = 5]) => ({ rentalProductId: id, startDateTime, durations: [{ durationId: 6376, endDateTime: "x", availability, capacity: 16 }] })),
    })),
    soldOutStartTimes: soldOut ?? [],
  },
});

/** The shop's answers: its products, and by date the products its calendar names and the day's sessions. */
type Shop = { products?: unknown[]; days?: Record<string, { ids: number[] } & Day> };
const run = async ({ products = [], days = {} }: Shop, args: Record<string, unknown>) => {
  const f = fakeFetch(({ url }) => {
    if (url.startsWith(`${API}/widgets/`)) return json({ data: { key: "planted-key", shop: { name: "A sauna" } } });
    if (url.startsWith(`${API}/available-products?`)) return json(products);
    if (url === `${API}/available-products/calendar`) {
      const named = Object.entries(days).map(([d, { ids }]) => [d, { status: "AVAILABLE", products: ids, fullyBookedProducts: [] }]);
      return json({ data: named.length ? Object.fromEntries(named) : [] });
    }
    return json(dayOf(days[url.split("/").at(-1)!] ?? {}));
  });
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
const AARHUS = { from: "2030-12-01", to: "2030-12-31", city: "aarhus" };
const GUS = { products: [product(1, "Saunagus med Planted 🔥 🔥")], days: { "2030-12-22": { ids: [1], starts: [[1, "2030-12-22T17:00:00+01:00"]] as Start[] } } };

describe("event list", () => {
  test("reads a session into a row: the widget's key, the period's days, the products, then the day", async () => {
    const { out, calls } = await run(GUS, AARHUS);
    expect(calls.map((c) => [c.method, c.url, c.body])).toEqual([
      ["GET", `${API}/widgets/519b85f7-90cc-4788-9ebb-4d64aa598076`, undefined],
      ["POST", `${API}/available-products/calendar`, { key: "planted-key", fromDate: "2030-12-01", toDate: "2030-12-31" }],
      ["GET", `${API}/available-products?key=planted-key&addon=0`, undefined],
      ["POST", `${API}/available-products/calendar/2030-12-22`, { key: "planted-key", products: [1] }],
    ]);
    expect(calls[0]!.headers["user-agent"]).toBe("hvaskerder (+https://github.com/hoaj/hvaskerder)");
    expect(out).toMatchObject({ source: "BookSpot (the booking of Surf Agency)", total: 1, complete: true, unreadable: 0 });
    expect(out.events).toEqual([
      {
        id: "surfagency-1-2030-12-22T17:00",
        title: "Saunagus med Planted",
        date: "2030-12-22",
        time: "17:00",
        endTime: "18:15",
        venue: "Surf Agency",
        address: "Fiskerivej 2F, 8000 Aarhus C",
        area: "aarhus",
        priceDKK: 160,
        free: false,
        priceText: "160 kr.",
        soldOut: null,
        cancelled: false,
        url: "https://surfagency.dk/saunagus-i-aarhus/",
        ticketUrl: "https://app.bookspot.io/widget/v3?widgetId=519b85f7-90cc-4788-9ebb-4d64aa598076",
        description: "Tre runder med is.",
      },
    ]);
  });

  test("without --city it is Copenhagen's sauna", async () => {
    const { out, calls } = await run(GUS, { from: "2030-12-22" });
    expect(calls[0]!.url).toBe(`${API}/widgets/383ed9a3-d24e-4ed2-8b95-ccc647a4f961`);
    expect(out.events[0]).toMatchObject({ id: "havgus-1-2030-12-22T17:00", venue: "Havgus", address: "Krudtløbsvej 35, 1439 København K", area: "kbh" });
  });

  test("several starts and days, soonest first; a day without a session is not asked", async () => {
    const { out, calls } = await run(
      {
        products: [product(1, "Saunagus"), product(2, "Fuldmåneceremoni"), product(3, "Privat Sauna event", { minimumQuantityPerStartTime: 2 })],
        days: {
          "2030-12-24": { ids: [3] },
          "2030-12-23": { ids: [1, 3], starts: [[1, "2030-12-23T19:00:00+01:00"]] },
          "2030-12-22": { ids: [2, 1], starts: [[2, "2030-12-22T20:00:00+01:00"], [1, "2030-12-22T17:00:00+01:00"], [1, "2030-12-22T19:00:00+01:00"]] },
        },
      },
      AARHUS,
    );
    expect(out.events.map((e: any) => [e.date, e.time, e.title])).toEqual([
      ["2030-12-22", "17:00", "Saunagus"],
      ["2030-12-22", "19:00", "Saunagus"],
      ["2030-12-22", "20:00", "Fuldmåneceremoni"],
      ["2030-12-23", "19:00", "Saunagus"],
    ]);
    expect(calls.slice(3).map((c) => [c.url.split("/").at(-1), c.body.products])).toEqual([["2030-12-23", [1]], ["2030-12-22", [2, 1]]]);
  });

  test("no row for what is private, hired, a membership, a course over days, or what the shop's own list leaves out", async () => {
    const products = [
      product(1, "Privat Saunagus Event 🔥"),
      product(2, "Møde- og selskabslokale \"Surfers Room\""),
      product(3, "Havgus Medlemsklub"),
      product(4, "Boardleje – 100 kr"),
      product(5, "Teamevent", { minimumQuantityPerStartTime: 4 }),
      product(6, "Sauna Facilitator", { durations: [{ id: 6376, lengthInSeconds: 259_200 }] }),
      product(7, "Social Sauna"),
      product(8, "SUP Intro kursus 🏄‍♂️"),
      product(9, "Social Run × Social Sauna"),
      product(10, "Saunagus Mester Kursus🌿"),
    ];
    const ids = products.map((p) => p.id);
    const { out, calls } = await run({ products, days: { "2030-12-22": { ids, starts: [[9, "2030-12-22T16:45:00+01:00"], [10, "2030-12-22T17:00:00+01:00"]] } } }, AARHUS);
    expect(calls.at(-1)!.body.products).toEqual([9, 10]);
    expect(out).toMatchObject({ complete: true, unreadable: 0 });
    expect(out.events.map((e: any) => e.title)).toEqual(["Social Run × Social Sauna", "Saunagus Mester Kursus"]);
  });

  test("sold out from the day's sold-out starts or when no place is left, once", async () => {
    const day = { ids: [1], starts: [[1, "2030-12-22T10:00:00+01:00", 0], [1, "2030-12-22T12:15:00+01:00", 1]] as Start[], soldOut: { "1": { "6376": ["10:00", "17:00"] } } };
    const { out } = await run({ ...GUS, days: { "2030-12-22": day } }, AARHUS);
    expect(out.events.map((e: any) => [e.time, e.endTime, e.soldOut])).toEqual([["10:00", "11:15", true], ["12:15", "13:30", null], ["17:00", "18:15", true]]);
  });

  test("a price of 0 is one the shop has not given; the shop's own name when there is no Danish one", async () => {
    const { out } = await run({ ...GUS, products: [product(1, null, { prices: [{ price: 0 }], description: null, durations: [] })] }, AARHUS);
    expect(out.events[0]).toMatchObject({ title: "GUS_1", priceDKK: null, priceText: null, free: null, endTime: null, description: null });
  });

  test("a calendar with no day ends there: an empty answer, and complete", async () => {
    const { out, calls } = await run({}, AARHUS);
    expect(calls).toHaveLength(2);
    expect(out).toMatchObject({ total: 0, complete: true, events: [] });
  });

  test("complete: false when the period takes in today, something cannot be read, or --limit cuts the list", async () => {
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
    expect((await run({}, { from: today })).out.complete).toBe(false);
    const start = await run({ ...GUS, days: { "2030-12-22": { ids: [1], starts: [[1, "2030-12-22T17:00:00+01:00"], [1, "soon"]] } } }, AARHUS);
    expect(start.out).toMatchObject({ complete: false, unreadable: 1, total: 1 });
    // the calendar names a product that the shop's list lacks
    const unknown = await run({ ...GUS, days: { "2030-12-22": { ids: [1, 99], starts: [[1, "2030-12-22T17:00:00+01:00"]] } } }, AARHUS);
    expect(unknown.out).toMatchObject({ complete: false, unreadable: 1, total: 1 });
    const cut = await run({ ...GUS, days: { "2030-12-22": { ids: [1], starts: [[1, "2030-12-22T17:00:00+01:00"], [1, "2030-12-22T19:00:00+01:00"]] } } }, { ...AARHUS, limit: 1 });
    expect(cut.out).toMatchObject({ complete: false, total: 2 });
    expect(cut.out.events).toHaveLength(1);
  });

  test("--query matches all words in the title or text, accents ignored", async () => {
    const shop = { products: [product(1, "Nytårs Wellness"), product(2, "Saunagus")], days: { "2030-12-22": { ids: [1, 2], starts: [[1, "2030-12-22T12:00:00+01:00"], [2, "2030-12-22T17:00:00+01:00"]] as Start[] } } };
    expect((await run(shop, { ...AARHUS, query: "NYTARS is" })).out.events.map((e: any) => e.title)).toEqual(["Nytårs Wellness"]);
  });

  test("a changed answer is Drift", async () => {
    expect((await failure(run({ ...GUS, products: [] }, AARHUS))).kind).toBe("drift");
    expect((await failure(run({ ...GUS, days: { søndag: { ids: [1] } } }, AARHUS))).kind).toBe("drift");
  });

  test("--to before --from, or a period of more than 31 days, is an input error", async () => {
    expect((await failure(run({}, { from: "2030-12-02", to: "2030-12-01" }))).kind).toBe("input");
    expect((await failure(run({}, { from: "2030-12-01", to: "2031-01-01" }))).kind).toBe("input");
  });

  test("dateTime reads a start in Copenhagen's time, plain a text without its emoji", () => {
    expect(dateTime("2030-12-22T09:05:00+01:00")).toEqual({ date: "2030-12-22", time: "09:05" });
    expect(dateTime("2030-07-01T18:00:00Z")).toEqual({ date: "2030-07-01", time: "20:00" });
    expect(dateTime("2030-02-30T09:05:00+01:00")).toBeNull();
    expect(plain("SUP & Oprydning ♻️ 🏄‍♂️ 3 x gus")).toBe("SUP & Oprydning 3 x gus");
    expect(plain(" 🔥 ")).toBeNull();
  });
});
