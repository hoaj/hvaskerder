import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { breaksOf } from "../src/lib/events";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => (home = tempHome()));
afterEach(() => home.cleanup());

const run = async (body: string, args: Record<string, unknown>) => {
  const f = fakeFetch(() => new Response(body, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } }));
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

const danish = (day: string, over: object = {}) => ({
  "@type": "ComedyEvent", name: "Open Mic Stand-up – Alberts, Aarhus", description: "Planted open mic", startDate: `${day}T20:00:00+01:00`, endDate: `${day}T22:00:00+01:00`,
  eventStatus: "https://schema.org/EventScheduled", url: "https://albertsbar.dk/stand-up/", offers: { "@type": "Offer", price: 0, availability: "https://schema.org/InStock" }, ...over,
});
const english = (day: string) => ({ ...danish(day), name: "English Open Mic – Alberts, Aarhus", startDate: `${day}T19:30:00+01:00`, endDate: `${day}T21:30:00+01:00`, url: "https://albertsbar.dk/stand-up/stand-up-in-english/" });
const BAR = { "@type": ["BarOrPub", "LocalBusiness"], name: "Alberts", geo: { "@type": "GeoCoordinates", latitude: 56.15703, longitude: 10.209 } };
const FAQ = { "@type": "FAQPage", mainEntity: [] };
/** The markup of the page, as captured, with a notice of the given lines beside its heading. */
const page = (shows: object[], notice: string[] = []) =>
  `<!doctype html><html><head><script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": [BAR, FAQ, ...shows] })}</script></head><body><header><a href="/nytaarsaften/">Nytårsaften</a></header>
  <main id="main"><p class="eyebrow">Søndag–torsdag</p><h1>Open mic. <em>Nye grin hver uge.</em></h1><p>Open mic stand-up er tilbage i kælderen på Store Torv – søndag til torsdag, hver uge.</p>
  <div class="hero__fact">${notice.map((l) => `<p>${l}</p>`).join("")}</div><dl><dt>Hvor længe har I haft stand-up?</dt><dd>Open mic har været i kælderen siden 1. januar 2017.</dd></dl><p>Billigbar kl. 22.00–00.00.</p></main></body></html>`;
// 2030: 22 December is a Sunday, 23 a Monday; 2031: 5 January is a Sunday, 6 a Monday.
const WEEKS = [english("2030-12-22"), english("2030-12-29"), english("2031-01-05"), danish("2030-12-23"), danish("2030-12-30"), danish("2030-12-31"), danish("2031-01-06"), danish("2031-01-07")];
const PERIOD = { from: "2030-12-20", to: "2031-01-07" };
const days = (out: any) => out.events.map((e: any) => `${e.date} ${e.time}`);
const NOTICE = ["Juleferie for stand-up", "Danske open mics: sidste gang mandag 23. december 2030 – vi er tilbage mandag 6. januar 2031.", "English Open Mic: sidste gang søndag 22. december 2030 – tilbage søndag 5. januar 2031."];

describe("event list", () => {
  test("reads a show into a row with one load of the page, saying what it is", async () => {
    const { out, calls } = await run(page([danish("2030-12-23"), english("2030-12-29")]), { from: "2030-12-23" });
    expect(calls.map((c) => c.url)).toEqual(["https://albertsbar.dk/stand-up/"]);
    expect(calls[0]!.headers["user-agent"]).toStartWith("hvaskerder ");
    expect(out).toMatchObject({ total: 1, complete: true, unreadable: 0, notices: [] });
    expect(out.events).toEqual([
      {
        id: "2030-12-23-2000",
        title: "Open Mic Stand-up",
        date: "2030-12-23",
        time: "20:00",
        endTime: "22:00",
        venue: "Alberts",
        address: "Store Torv 3, 8000 Aarhus C",
        area: "aarhus",
        point: { lat: 56.15703, lng: 10.209 },
        priceDKK: 0,
        free: true,
        priceText: "Gratis entré",
        soldOut: null,
        cancelled: false,
        url: "https://albertsbar.dk/stand-up/",
        ticketUrl: null,
        description: "Planted open mic",
      },
    ]);
  });

  test("without a notice every show of the period, soonest first", async () => {
    const { out } = await run(page(WEEKS), PERIOD);
    expect(days(out)).toEqual(["2030-12-22 19:30", "2030-12-23 20:00", "2030-12-29 19:30", "2030-12-30 20:00", "2030-12-31 20:00", "2031-01-05 19:30", "2031-01-06 20:00", "2031-01-07 20:00"]);
    expect(out.complete).toBe(true);
  });

  test("the shows inside the announced break are left out, the Danish and the English each by its own line", async () => {
    const { out } = await run(page(WEEKS, NOTICE), PERIOD);
    expect(days(out)).toEqual(["2030-12-22 19:30", "2030-12-23 20:00", "2031-01-05 19:30", "2031-01-06 20:00", "2031-01-07 20:00"]);
    expect(out).toMatchObject({ complete: true, unreadable: 0, notices: NOTICE });
    // whole and empty: the server may take away what it had
    expect((await run(page(WEEKS, NOTICE), { from: "2030-12-30" })).out).toMatchObject({ events: [], complete: true });
  });

  test("a notice in words it does not know gives no show, and says that they may be missing", async () => {
    for (const line of ["Juleferie – følg med på Facebook", "Næste open mic er mandag 6. januar", "Open mic i aften er aflyst", "Vi holder lukket 24/12-4/1", "Stand-up vender tilbage i februar", "We're back Sunday 5 January."]) {
      const { out } = await run(page(WEEKS, [line]), PERIOD);
      expect([line, out.events, out.complete, out.unreadable, out.notices]).toEqual([line, [], false, 8, [line]]);
    }
    // also beside one it knows
    expect((await run(page(WEEKS, [...NOTICE, "Ingen open mic tirsdag 7. januar"]), PERIOD)).out).toMatchObject({ events: [], complete: false });
    expect((await run(page(WEEKS, ["Vi holder lukket 24/12"]), { from: "2030-12-28" })).out).toMatchObject({ events: [], complete: false, unreadable: 1 });
  });

  test("not complete: past the last listed day, an unreadable show, the limit, today in the period, no show at all", async () => {
    expect((await run(page(WEEKS), { ...PERIOD, to: "2031-01-08" })).out).toMatchObject({ total: 8, complete: false });
    expect((await run(page([...WEEKS, danish("snart")]), PERIOD)).out).toMatchObject({ total: 8, unreadable: 1, complete: false });
    const cut = (await run(page(WEEKS), { ...PERIOD, limit: 2 })).out;
    expect([cut.total, cut.events.length, cut.complete]).toEqual([8, 2, false]);
    expect((await run(page(WEEKS), { to: "2031-01-07" })).out).toMatchObject({ total: 8, complete: false });
    expect((await run(page([]), PERIOD)).out).toMatchObject({ events: [], complete: false });
  });

  test("a cancelled show only with --include-cancelled; a price and sold out as the page says", async () => {
    const body = page([danish("2030-12-23", { eventStatus: "https://schema.org/EventCancelled" }), danish("2030-12-30", { offers: { price: "50.00", availability: "https://schema.org/SoldOut" } }), danish("2030-12-31", { offers: null })]);
    expect(days((await run(body, PERIOD)).out)).toEqual(["2030-12-30 20:00", "2030-12-31 20:00"]);
    const rows = (await run(body, { ...PERIOD, includeCancelled: true })).out.events;
    expect(rows.map((e: any) => [e.cancelled, e.priceDKK, e.free, e.priceText, e.soldOut])).toEqual([[true, 0, true, "Gratis entré", null], [false, 50, false, "50 kr.", true], [false, null, null, null, null]]);
  });

  test("a page of another shape is Drift", async () => {
    expect((await failure(run("<!doctype html><html><body><main>New design</main></body></html>", PERIOD))).kind).toBe("drift");
    expect((await failure(run(page([danish("snart")]), PERIOD))).kind).toBe("drift");
  });

  test("bad input fails before any request", async () => {
    expect((eventList.args as any).safeParse({ from: "2030-02-30" }).success).toBe(false);
    expect((await failure(run(page(WEEKS), { from: "2030-12-02", to: "2030-12-01" }))).kind).toBe("input");
  });
});

describe("the days of a break", () => {
  const LINES = ["Danske open mics: sidste gang tirsdag 22. december – vi er tilbage mandag 4. januar.", "English Open Mic: sidste gang søndag 13. december – tilbage søndag 10. januar."];
  const BREAKS = [{ english: false, last: "2026-12-22", back: "2027-01-04" }, { english: true, last: "2026-12-13", back: "2027-01-10" }];

  test("without a year they are the ones nearest today, before, in and after the break", () => {
    for (const today of ["2026-12-05", "2026-12-27", "2027-01-20"]) expect(breaksOf(LINES, today)).toEqual({ breaks: BREAKS, notices: LINES, unclear: false });
    expect(breaksOf([LINES.join(" ")], "2026-12-27").breaks).toEqual(BREAKS); // both in one line
  });

  test("words that name neither, or both, are of all the shows", () => {
    expect(breaksOf(["Sommerferie: sidste gang 25. juni – tilbage igen 9. august"], "2026-06-01").breaks).toEqual([{ english: null, last: "2026-06-25", back: "2026-08-09" }]);
    expect(breaksOf(["Dansk og engelsk open mic: sidste gang 25. juni, og vi er tilbage 9. august"], "2026-06-01").breaks).toMatchObject([{ english: null }]);
  });

  test("a weekday that does not fit, or a return before the last time, is not understood", () => {
    for (const line of ["Sidste gang mandag 22. december – tilbage mandag 4. januar", "Sidste gang 22. december 2026 – tilbage 4. januar 2026"]) expect(breaksOf([line], "2026-12-27")).toMatchObject({ breaks: [], unclear: true });
  });

  test("a day of an earlier year, and the page's other words, are no notice", () => {
    expect(breaksOf(["I kælderen siden 1. januar 2017.", "Open mic stand-up er tilbage i kælderen", "Søndag 19.30–21.30 · døre 18.00", "You may come early"], "2026-12-27")).toEqual({ breaks: [], notices: [], unclear: false });
  });
});
