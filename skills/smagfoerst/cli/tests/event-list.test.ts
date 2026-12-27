import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { dateIn, timing } from "../src/lib/events";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => {
  home = tempHome();
  timing.pauseMs = 0;
});
afterEach(() => home.cleanup());

/** `answer` gives the products of a search: its year and page. */
const run = async (answer: (year: string, page: number) => unknown, args: Record<string, unknown>) => {
  const f = fakeFetch((c) => {
    const q = new URL(c.url).searchParams;
    return Response.json(answer(q.get("search")!, Number(q.get("page"))));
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

const TID = "TID: Fredag d. 10. januar 2031, kl. 19.00 til ca. 21.00";
const STED = "STED: Butikken på Jægergårdsgade 32, 8000 Aarhus C";
type P = { id?: number; name?: string; tid?: string; sted?: string; price?: string; stock?: boolean; category?: string | null };
// A tasting among the shop's products, as captured.
const product = (p: P = {}) => ({
  id: p.id ?? 901,
  name: p.name ?? "Planted Vinsmagning d. 10. januar 2031",
  permalink: `https://smagfoerst.dk/planted-${p.id ?? 901}/`,
  short_description: "",
  description: `<p>${p.tid ?? TID}<br />\n${p.sted ?? STED}</p>\n<p>INFO:<br />\nVi smager 6 vine &#8211; og br&oslash;d.</p>\n<p>Vi ses!</p>\n<p>OBS!<br />\nDenne billet kan ikke refunderes.</p>`,
  prices: { price: p.price ?? "33900", regular_price: "33900", currency_code: "DKK", currency_minor_unit: 2 },
  is_in_stock: p.stock ?? true,
  categories: p.category === null ? [] : [{ id: 70, name: "Planlagte Smagninger", slug: p.category ?? "planlagte-smagninger-aarhus" }],
});
const PERIOD = { from: "2031-01-01", to: "2031-01-31" };

describe("event list", () => {
  test("reads a product into a row with one search for the year, saying what it is", async () => {
    const { out, calls } = await run(() => [product({ name: "Rom: Fransk &amp; &#8220;Britisk&#8221; d. 10. Januar 2031", price: "33950" })], PERIOD);
    expect(calls.map((c) => c.url)).toEqual(["https://smagfoerst.dk/wp-json/wc/store/v1/products?search=2031&per_page=100&page=1"]);
    expect(calls[0]!.headers["user-agent"]).toBe("hvaskerder (+https://github.com/hoaj/hvaskerder)");
    expect(out).toMatchObject({ total: 1, complete: true, unreadable: 0 });
    expect(out.events).toEqual([
      {
        id: "901",
        title: "Rom: Fransk & “Britisk”",
        date: "2031-01-10",
        time: "19:00",
        endTime: "21:00",
        venue: "Smag Først",
        address: "Jægergårdsgade 32, 8000 Aarhus C",
        area: "aarhus",
        priceDKK: 339.5,
        free: false,
        priceText: "339,5 kr.",
        soldOut: null,
        cancelled: false,
        url: "https://smagfoerst.dk/planted-901/",
        ticketUrl: "https://smagfoerst.dk/planted-901/",
        description: "Vi smager 6 vine – og brød.\nVi ses!",
      },
    ]);
  });

  test("the date is the name's, whatever the text says; the hours are the text's", async () => {
    const at = async (tid: string) => {
      const e = (await run(() => [product({ tid })], PERIOD)).out.events[0];
      return [e.date, e.time, e.endTime];
    };
    expect(await at("TID: Lørdag d. 10. februar 2030 , kl. 14.00 til ca. 16.00")).toEqual(["2031-01-10", "14:00", "16:00"]);
    expect(await at("Tid: Fredag d. 10. januar kl 19.00 til ca 21")).toEqual(["2031-01-10", "19:00", "21:00"]);
    expect(await at("TID: Fredag d. 10. januar, kl.9.30")).toEqual(["2031-01-10", "09:30", null]);
    expect(await at("Tidspunktet kommer")).toEqual(["2031-01-10", null, null]);
  });

  test("a date in a name", () => {
    expect(dateIn("Champagnesmagning NYTÅR d. 29. december 2030")).toMatchObject({ date: "2030-12-29", words: " d. 29. december 2030" });
    expect(["Bordeaux 2031", "Vinsmagning d. 31. februar 2031", "Privat Vinsmagning efter aftale"].map(dateIn)).toEqual([null, null, null]);
  });

  test("another place than the shop; the shop's street spelt with aa", async () => {
    const { out } = await run(() => [product({ sted: "Sted: Turbinehallen, Kalkværksvej 12, 8000 Aarhus C" }), product({ id: 902, sted: "Sted: Butikken på Jægergaardsgade 32, 8000 Aarhus C." })], PERIOD);
    expect(out.events.map((e: any) => [e.venue, e.address])).toEqual([["Turbinehallen", "Kalkværksvej 12, 8000 Aarhus C"], ["Smag Først", "Jægergårdsgade 32, 8000 Aarhus C"]]);
  });

  test("no row for a bottle; a dated tasting outside the shop's category counts", async () => {
    const { out } = await run(() => [product({ name: "Kalendervin 2031", category: "roedvin" }), product({ id: 902, category: null })], PERIOD);
    expect(out).toMatchObject({ total: 1, complete: true, unreadable: 0, events: [{ id: "902" }] });
  });

  test("sold out when it is out of stock; a cancelled one only with --include-cancelled; no price", async () => {
    const answer = () => [product({ stock: false }), product({ id: 902, name: "AFLYST: Planted d. 11. januar 2031" }), product({ id: 903, name: "Planted d. 12. januar 2031", price: "0" })];
    const { out } = await run(answer, PERIOD);
    expect(out.events).toMatchObject([{ id: "901", soldOut: true }, { id: "903", soldOut: null, priceDKK: null, free: null, priceText: null }]);
    expect((await run(answer, { ...PERIOD, includeCancelled: true })).out.events[1]).toMatchObject({ id: "902", cancelled: true });
  });

  test("a period over New Year is one search for each year; each product once, soonest first", async () => {
    const both = product({ id: 903, name: "Fra 2030 til 2031 d. 2. januar 2031" });
    const { out, calls } = await run((year) => (year === "2030" ? [both, product({ id: 902, name: "Planted d. 29. december 2030" }), product({ id: 900, name: "Planted d. 1. december 2030" })] : [product(), both]), { from: "2030-12-27", to: "2031-01-10" });
    expect(calls.map((c) => new URL(c.url).searchParams.get("search"))).toEqual(["2030", "2031"]);
    expect(out.events.map((e: any) => e.id)).toEqual(["902", "903", "901"]);
    expect(out).toMatchObject({ total: 3, complete: true });
  });

  test("asks for the next page after a full one, and stops after five", async () => {
    const full = (page: number) => Array.from({ length: 100 }, (_, i) => product({ id: page * 1000 + i }));
    const two = await run((_, page) => (page === 1 ? full(page) : [product()]), { ...PERIOD, limit: 300 });
    expect(two.calls.map((c) => new URL(c.url).searchParams.get("page"))).toEqual(["1", "2"]);
    expect(two.out).toMatchObject({ total: 101, complete: true });
    const cut = await run((_, page) => (page === 1 ? full(page) : full(page).map((p) => ({ ...p, name: "Planted d. 1. marts 2031" }))), { ...PERIOD, limit: 300 });
    expect(cut.calls).toHaveLength(5);
    expect(cut.out).toMatchObject({ total: 100, complete: false });
  });

  test("complete: today counts, since the shop keeps a tasting after it was held; not the past, an unreadable one, or a cut list", async () => {
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
    expect((await run(() => [], { from: today })).out).toMatchObject({ complete: true, total: 0 });
    expect((await run(() => [], { from: "2024-01-01" })).out.complete).toBe(false);
    expect((await run(() => [product(), product({ id: 902, name: "Vinsmagning i 2031" })], PERIOD)).out).toMatchObject({ complete: false, unreadable: 1, total: 1 });
    expect((await run(() => [product(), product({ id: 902 })], { ...PERIOD, limit: 1 })).out).toMatchObject({ complete: false, total: 2, events: [{ id: "901" }] });
  });

  test("tastings none of which has a date in its name are drift", async () => {
    expect((await failure(run(() => [product({ name: "Vinsmagning 2031" })], PERIOD))).kind).toBe("drift");
  });

  test("--to before --from is an input failure", async () => {
    expect((await failure(run(() => [], { from: "2031-01-31", to: "2031-01-01" }))).kind).toBe("input");
  });
});
