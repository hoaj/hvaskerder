import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { priceOf, timing, whenOf } from "../src/lib/events";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => {
  home = tempHome();
  timing.pauseMs = 0;
  timing.maxMs = 200_000;
});
afterEach(() => home.cleanup());

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json; charset=utf-8" } });

type P = Record<string, unknown> & { id: number };
// A lecture in the programme's search, as captured.
const product = (over: Partial<P> = {}): P => ({
  id: 1, visibleId: "2711-001", name: " Planted  lecture ", urlName: "samfund-og-verden/planted-lecture-2711-001", areaUrlName: "aarhus", categoryName: "Samfund & verden", teaser: "Forelæsning",
  description: "<p>The first lines.</p>", events: 1, startDate: "2031-01-20T17:30:00", endDate: "2031-01-20T19:15:00", locationSummary: "Aarhus C", cancelled: false, admissionClosed: false, buttonLink: null, ...over,
});
const HALL = { id: 9, name: "AU, bygning 1530, lokale G122", address: "Ny Munkegade 118", postalCode: 8000, city: "Aarhus C" };
const PRICES = [{ description: "Standard", type: "Normal", value: "195,00 kr." }, { description: "Studerende", type: "Student", value: "95,00 kr." }];
// Its own page's answer.
const detail = (over: Record<string, unknown> = {}, location: unknown = HALL, available = 20) => ({
  description: "<p>A planted&nbsp;line.</p>\n<ul><li>One</li><li>Two</li></ul>", note: null, priceSummary: null, prices: PRICES, courses: [{ id: 2, available, events: [{ id: 3, location }] }], ...over,
});

type Site = { products: P[]; details?: Record<number, unknown>; perPage?: number };
const run = async ({ products, details = {}, perPage = 500 }: Site, args: Record<string, unknown>) => {
  const f = fakeFetch(({ url }) => {
    const { pathname, searchParams } = new URL(url);
    const id = /^\/api\/shop\/product\/1\/(\d+)$/.exec(pathname)?.[1];
    if (id) return Number(id) in details && details[Number(id)] === null ? new Response(null, { status: 204 }) : json(details[Number(id)] ?? detail());
    const page = Number(searchParams.get("page"));
    return json({ page, totalItems: products.length, totalPages: Math.ceil(products.length / perPage), items: products.slice((page - 1) * perPage, page * perPage) });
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
const PERIOD = { from: "2031-01-01", to: "2031-01-31", city: "aarhus" };
const ids = (out: any) => out.events.map((e: any) => e.id);

describe("event list", () => {
  test("reads a lecture into a row: the programme's search, then the lecture's own answer for its hall", async () => {
    const { out, calls } = await run({ products: [product()] }, PERIOD);
    expect(calls.map((c) => [c.method, c.url])).toEqual([
      ["POST", "https://fuau.dk/api/shop/products?page=1&pageSize=500"],
      ["GET", "https://fuau.dk/api/shop/product/1/1"],
    ]);
    expect(calls[0]!.body).toMatchObject({ siteId: 1, areaId: 1, oneTimeEvent: 1, keyAccountOnly: false });
    expect(calls[0]!.headers["user-agent"]).toBe("hvaskerder (+https://github.com/hoaj/hvaskerder)");
    expect(out).toMatchObject({ source: "Folkeuniversitetet (fuau.dk)", complete: true, unreadable: 0 });
    expect(out.events).toEqual([
      {
        id: "1",
        title: "Planted lecture",
        category: "Samfund & verden",
        date: "2031-01-20",
        time: "17:30",
        endTime: "19:15",
        venue: "Aarhus Universitet, bygning 1530, lokale G122",
        address: "Ny Munkegade 118, 8000 Aarhus C",
        area: "aarhus",
        priceDKK: 195,
        free: false,
        priceText: "195 kr., studerende 95 kr.",
        soldOut: null,
        cancelled: false,
        url: "https://fuau.dk/aarhus/program/samfund-og-verden/planted-lecture-2711-001",
        ticketUrl: null,
        description: "Forelæsning\nA planted line.\nOne\nTwo",
      },
    ]);
  });

  test("no request for a course, a weekend, a livestream or another day; soonest first", async () => {
    const products = [
      product({ id: 1, startDate: "2031-01-22T10:00:00", endDate: "2031-01-22T14:00:00" }),
      product({ id: 2, events: 5 }),
      product({ id: 3, endDate: "2031-01-21T13:30:00" }),
      product({ id: 4, locationSummary: "Streames live på Teams. Du modtager et link." }),
      product({ id: 5, startDate: "2031-02-01T17:30:00", endDate: "2031-02-01T19:15:00" }),
      product({ id: 6 }),
    ];
    const { out, calls } = await run({ products }, PERIOD);
    expect(ids(out)).toEqual(["6", "1"]);
    expect(calls).toHaveLength(3);
    expect(out.complete).toBe(true);
  });

  test("--city asks for the city's own programme; a lecture outside the city is no row", async () => {
    const details = { 1: detail({}, { ...HALL, name: "AU, Campus Emdrup, Bygning B, lokale B153", address: "Tuborgvej 164", postalCode: 2400, city: "København NV" }), 2: detail({}, { ...HALL, name: "Ordrupgaard", address: "Vilvordevej 110", postalCode: 2920, city: "Charlottenlund" }) };
    const { out, calls } = await run({ products: [product(), product({ id: 2 })], details }, { from: PERIOD.from, to: PERIOD.to });
    expect(calls[0]!.body).toMatchObject({ areaId: 2 });
    expect(out.events).toMatchObject([{ id: "1", area: "kbh", venue: "Campus Emdrup, Bygning B, lokale B153", address: "Tuborgvej 164, 2400 København NV" }]);
    expect(out.complete).toBe(true);
  });

  test("full when no seat is left; cancelled only with --include-cancelled; another ticket seller", async () => {
    const products = [product(), product({ id: 2, admissionClosed: true }), product({ id: 3, cancelled: true, buttonLink: "https://www.musikhuset.dk/planted" })];
    const details = { 1: detail({}, HALL, 0) };
    expect((await run({ products, details }, PERIOD)).out.events.map((e: any) => [e.id, e.soldOut])).toEqual([["1", true], ["2", true]]);
    const { out } = await run({ products, details }, { ...PERIOD, includeCancelled: true });
    expect(out.events[2]).toMatchObject({ id: "3", cancelled: true, soldOut: null, ticketUrl: "https://www.musikhuset.dk/planted" });
  });

  test("the town is not said twice when the street's field has it", async () => {
    const { out } = await run({ products: [product()], details: { 1: detail({}, { ...HALL, address: "Kystpromenaden 2, 8000 Aarhus" }) } }, PERIOD);
    expect(out.events[0].address).toBe("Kystpromenaden 2, 8000 Aarhus");
  });

  test("reads on to the last page", async () => {
    const products = [1, 2, 3].map((id) => product({ id }));
    const { out, calls } = await run({ products, perPage: 2 }, PERIOD);
    expect(calls.filter((c) => c.method === "POST").map((c) => new URL(c.url).searchParams.get("page"))).toEqual(["1", "2"]);
    expect(ids(out)).toEqual(["1", "2", "3"]);
    expect(out.complete).toBe(true);
  });

  test("complete: false when the period takes in today, --limit or the time cuts it, or the programme is empty", async () => {
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
    const products = [product(), product({ id: 2 })];
    expect((await run({ products }, { from: today, city: "aarhus" })).out.complete).toBe(false);
    const cut = await run({ products }, { ...PERIOD, limit: 1 });
    expect([ids(cut.out), cut.out.complete, cut.calls.length]).toEqual([["1"], false, 2]);
    expect((await run({ products: [] }, PERIOD)).out).toMatchObject({ events: [], complete: false });
    timing.maxMs = 0;
    expect((await run({ products }, PERIOD)).out).toMatchObject({ events: [], complete: false });
  });

  test("one lecture that is gone, has no hall or no start is unreadable; none that can be read is Drift", async () => {
    const products = [product(), product({ id: 2 }), product({ id: 3 }), product({ id: 4, startDate: null })];
    const { out } = await run({ products, details: { 2: null, 3: detail({}, null) } }, PERIOD);
    expect(out).toMatchObject({ complete: false, unreadable: 3 });
    expect(ids(out)).toEqual(["1"]);
    expect((await failure(run({ products: [product()], details: { 1: null } }, PERIOD))).kind).toBe("drift");
  });

  test("--query matches all words in the title, the subject or the first lines, accents ignored, before any lecture is read", async () => {
    const products = [product(), product({ id: 2, name: "Filosofi på café" })];
    const { out, calls } = await run({ products }, { ...PERIOD, query: "CAFE samfund" });
    expect(ids(out)).toEqual(["2"]);
    expect(calls).toHaveLength(2);
  });

  test("--to before --from is an input error", async () => {
    expect((await failure(run({ products: [] }, { from: "2031-01-02", to: "2031-01-01" }))).kind).toBe("input");
  });

  test("prices: the site's words when it has some, free at 0 kr., thousands", () => {
    const at = (value: string, priceSummary: string | null = null) => priceOf({ prices: [{ type: "Normal", description: "Standard", value }], priceSummary });
    expect(at("0,00 kr.", "Gratis. Bare mød op!")).toEqual({ priceDKK: 0, free: true, priceText: "Gratis. Bare mød op!" });
    expect(at("0,00 kr.")).toEqual({ priceDKK: 0, free: true, priceText: "Gratis" });
    expect(at("1.600,00 kr.")).toEqual({ priceDKK: 1600, free: false, priceText: "1.600 kr." });
    expect(priceOf({ prices: [], priceSummary: null })).toEqual({ priceDKK: null, free: null, priceText: null });
  });

  test("whenOf reads the day and the hours as the site gives them, in Copenhagen's time", () => {
    expect(whenOf(product() as any)).toEqual({ date: "2031-01-20", time: "17:30", endTime: "19:15" });
    expect(whenOf(product({ startDate: "2031-02-30T17:30:00" }) as any)).toBeNull();
  });
});
