import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { ageOf, eventPages, hoursOf, priceOf, timing } from "../src/lib/events";
import { hasOtherDate, plain, specialDays, whenOf } from "../src/lib/when";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => (home = tempHome()));
afterEach(() => home.cleanup());
const real = { ...timing };
beforeAll(() => void (timing.pauseMs = 0));
afterAll(() => void Object.assign(timing, real));

const SPANIEN = "/svoemmehaller/badeanstalten-spanien";
const GUS = `${SPANIEN}/arrangementer-i-badeanstalten-spanien/ugens-gus`;
const NIGHT = `${SPANIEN}/arrangementer-i-badeanstalten-spanien/plantet-aften`;
const HOURS = `${SPANIEN}/aabningstider`;
const sitemap = (paths: string[]) => `<?xml version="1.0" encoding="utf-8"?><urlset>${paths.map((p) => `<url><loc>https://vigirbyenpuls.dk${p}</loc></url>`).join("")}</urlset>`;
type P = { title?: string; lead?: string; lines?: string[]; changed?: string; hall?: string; tickets?: string };
/** A page as Umbraco draws it. */
const page = ({ title = "Plantet aften", lead = "", lines = [], changed = "17. november 2030", hall = "Badeanstalten Spanien", tickets = "" }: P = {}) => `<!doctype html><html><body>
<nav class="breadcrumb">${["Vigirbyenpuls", "Svømmehaller", hall, "Arrangementer", title].map((c) => `<span class="breadcrumb-item">${c}</span>`).join("")}</nav>
<h1>${title}</h1><div class="hero__article__text">${lead ? `<p>${lead}</p>` : ""}</div>
<div id="page-content"><div class="rich-text">${lines.map((l) => `<p>${l}</p>`).join("")}<p>Vi ses</p></div>${tickets ? `<a href="${tickets}">Køb billet her</a>` : ""}</div>
<section class="mb--large"><div class="label"><span>Sidst opdateret: ${changed}</span></div></section></body></html>`;
const WEEKLY = page({ title: "Tirsdags- og torsdagsgus", lines: ["Hver tirsdag kl. 18.00-19.30.", "Hver torsdag kl. 18.00-19.25 og 19.30-21.00.", "Prisen er 95 kr. pr. person.", "Arrangementet er for personer 15+."] });
const OPEN = page({ title: "Åbningstider", lines: ["Mandag kl. 6-20", "24.-26. december LUKKET", "27.-30. december kl. 08.00 - 16.00", "31. december LUKKET", "1. januar LUKKET"], changed: "10. december 2030" });

/** The site, by path; a number is a status. */
const run = async (pages: Record<string, string | number>, args: Record<string, unknown>) => {
  const f = fakeFetch((c: { url: string }) => {
    const { pathname } = new URL(c.url);
    if (pathname === "/sitemapxml") return new Response(sitemap(Object.keys(pages)), { headers: { "content-type": "text/xml; charset=utf-8" } });
    const own = pages[pathname] ?? 404;
    return new Response(typeof own === "number" ? "<!doctype html><html></html>" : own, { status: typeof own === "number" ? own : 200, headers: { "content-type": "text/html; charset=utf-8" } });
  });
  const c = new Client(site, { ...makeDeps(f.fetch, home.dir).deps, retryDelays: [] }, { confirm: false });
  const out = (await eventList.run((eventList.args as any).parse(args), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} })) as any;
  eventList.output!.parse(out);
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
const when = (lines: string[], changed = "2030-11-17") => whenOf(lines.map(plain), changed);
const days = (lines: string[], changed?: string) => when(lines, changed).showings.map((s) => [s.date, s.span?.start ?? null, s.span?.end ?? null]);

describe("event list", () => {
  test("an evening with its date in the lead, and what the page says of it", async () => {
    const night = page({ lead: "Kom til gus torsdag den 2. januar 2031 kl. 17-20.", lines: ["Prisen er 95 kr. pr. person.", "Medbring håndklæde."], tickets: "https://computicket.dk/x/booking?types=81&fbclid=abc_123" });
    const { out, calls } = await run({ [NIGHT]: night, "/nyheder/2030/arrangementer/x": page() , "/om/kontakt": page() }, { from: "2031-01-01", to: "2031-01-09" });
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual(["/sitemapxml", "/nyheder/2030/arrangementer/x", NIGHT].sort((a, b) => (a === "/sitemapxml" ? -1 : b === "/sitemapxml" ? 1 : a === NIGHT ? -1 : 1)));
    for (const c of calls) expect(c.headers["user-agent"]).toStartWith("hvaskerder ");
    expect(out).toMatchObject({ complete: true, unreadable: 0 });
    expect(out.events).toEqual([
      {
        id: "badeanstalten-spanien-plantet-aften-2031-01-02-1700", title: "Plantet aften", date: "2031-01-02", time: "17:00", endTime: "20:00", venue: "Badeanstalten Spanien", address: "Spanien 1, 8000 Aarhus C",
        area: "aarhus", priceDKK: 95, free: false, priceText: "95 kr. pr. person", ageFrom: null, soldOut: null, cancelled: false, url: `https://vigirbyenpuls.dk${NIGHT}`,
        ticketUrl: "https://computicket.dk/x/booking?types=81", description: "Kom til gus torsdag den 2. januar 2031 kl. 17-20.\nPrisen er 95 kr. pr. person.\nMedbring håndklæde.\nVi ses",
      },
    ]);
  });

  test("a weekly one on its weekdays, not on a holiday nor when the hall is shut or closes before it", async () => {
    const pages = { [GUS]: WEEKLY, [HOURS]: OPEN };
    // 24, 26 and 31 December 2030 and 2 January 2031 are Tuesdays and Thursdays
    const { out, calls } = await run(pages, { from: "2030-12-17", to: "2031-01-07" });
    expect(out.events.map((e: any) => [e.date, e.time, e.endTime, e.title, e.ageFrom])).toEqual([
      ["2030-12-17", "18:00", "19:30", "Tirsdagsgus", 15],
      ["2030-12-19", "18:00", "19:25", "Torsdagsgus", 15],
      ["2030-12-19", "19:30", "21:00", "Torsdagsgus", 15],
      ["2031-01-02", "18:00", "19:25", "Torsdagsgus", 15],
      ["2031-01-02", "19:30", "21:00", "Torsdagsgus", 15],
      ["2031-01-07", "18:00", "19:30", "Tirsdagsgus", 15],
    ]);
    expect(out).toMatchObject({ complete: true, unreadable: 0 });
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual(["/sitemapxml", GUS, HOURS]);
    // the hall closes at 16 on the 30th; a hall that says nothing of it still has the holidays off
    const early = page({ title: "Mandagsgus", lines: ["Hver mandag kl. 18 og 14.30-15.30."] });
    expect((await run({ [GUS]: early, [HOURS]: OPEN }, { from: "2030-12-30" })).out.events.map((e: any) => e.time)).toEqual(["14:30"]);
    expect((await run({ [GUS]: WEEKLY }, { from: "2030-12-24", to: "2031-01-01" })).out.events).toEqual([]);
  });

  test("a weekly rule the page no longer has is gone; an entrance that comes on top is no price", async () => {
    const off = page({ title: "Tirsdagsgus - varme", lines: ["Vi holder pause."] });
    const on = page({ title: "Tirsdagsgus - varme", lines: ["Det er hver tirsdag kl. 18, 19 og 20.", "Prisen er 15 kr. pr. gang + almindelig entré."] });
    expect((await run({ [GUS]: off, [NIGHT]: page({ lines: ["2. januar 2031 kl. 17"] }) }, { from: "2031-01-07" })).out).toMatchObject({ events: [], complete: true, undated: ["Tirsdagsgus - varme"] });
    expect((await run({ [GUS]: on }, { from: "2031-01-07" })).out.events).toMatchObject(["18:00", "19:00", "20:00"].map((time) => ({ title: "Tirsdagsgus", time, endTime: null, priceDKK: null, free: false, priceText: "15 kr. pr. gang + almindelig entré" })));
  });

  test("cancelled is left out unless asked for; sold out is said", async () => {
    const off = { [NIGHT]: page({ title: "Plantet aften - AFLYST", lines: ["2. januar 2031 kl. 17"] }) };
    expect((await run(off, { from: "2031-01-02" })).out).toMatchObject({ events: [], complete: true });
    expect((await run(off, { from: "2031-01-02", includeCancelled: true })).out.events).toMatchObject([{ cancelled: true }]);
    expect((await run({ [NIGHT]: page({ lead: "UDSOLGT", lines: ["2. januar 2031 kl. 17"] }) }, { from: "2031-01-02" })).out.events).toMatchObject([{ soldOut: true }]);
  });

  test("not complete: a page that is gone, opening hours that are, a date in another form, the limit, and a period that has begun", async () => {
    const dated = page({ lines: ["2. januar 2031 kl. 17"] });
    expect((await run({ [GUS]: 404, [NIGHT]: dated }, { from: "2031-01-02" })).out).toMatchObject({ events: [{ time: "17:00" }], unreadable: 1, complete: false });
    // without its opening hours nothing says the hall is open
    expect((await run({ [GUS]: WEEKLY, [HOURS]: 404 }, { from: "2031-01-02" })).out).toMatchObject({ events: [], unreadable: 1, complete: false });
    expect((await run({ [GUS]: page({ lines: ["Torsdag 2/1 kl. 18"] }), [NIGHT]: dated }, { from: "2031-01-02" })).out).toMatchObject({ unreadable: 1, complete: false });
    expect((await run({ [GUS]: WEEKLY, [HOURS]: OPEN }, { from: "2031-01-02", limit: 1 })).out).toMatchObject({ events: [{ time: "18:00" }], complete: false });
    expect((await run({ [NIGHT]: dated }, { from: "2020-01-02" })).out).toMatchObject({ complete: false });
  });

  test("Drift: no page of an event, none that can be read, and none that says when", async () => {
    for (const pages of [{ "/om/kontakt": page() }, { [GUS]: 404, [NIGHT]: 404 }, { [GUS]: page(), [NIGHT]: page() }] as Record<string, string | number>[]) {
      expect((await failure(run(pages, { from: "2031-01-02" }))).kind).toBe("drift");
    }
  });

  test("bad input fails before any request", async () => {
    expect((eventList.args as any).safeParse({ from: "2030-02-30" }).success).toBe(false);
    expect((await failure(run({}, { from: "2030-01-02", to: "2030-01-01" }))).kind).toBe("input");
  });
});

describe("when", () => {
  test("a date with its hours: the year is stated, given by the weekday, or the next from the page's last change", () => {
    expect(days(["lørdag den 24. april 2027 kl. 17-20"])).toEqual([["2027-04-24", "17:00", "20:00"]]);
    expect(days(["16. januar kl. 18:00-20:00"])).toEqual([["2031-01-16", "18:00", "20:00"]]);
    expect(days(["27. og 28. november kl. 18:00-20:00"])).toEqual([["2030-11-27", "18:00", "20:00"], ["2030-11-28", "18:00", "20:00"]]);
    // changed after it was held
    expect(days(["1. november kl. 18"])).toEqual([["2030-11-01", "18:00", null]]);
    // 14 February is a Friday in 2031, a Saturday in 2032
    expect(days(["fredag d. 14. februar kl. 18"])).toEqual([["2031-02-14", "18:00", null]]);
    expect(days(["31. februar kl. 18"])).toEqual([]);
  });

  test("two showings of a day, and the hours that stand on lines of their own", () => {
    expect(days(["Lørdag den 12. december 2026 kl. 16.30-19.30 og 19.30-22.30"])).toEqual([["2026-12-12", "16:30", "19:30"], ["2026-12-12", "19:30", "22:30"]]);
    const party = when(["Det er fredag d. 5. februar.", "For 1.-3. klasse", "Tid: kl. 16.30 – 19.00", "For 4.-6. klasse", "Tid: kl. 19.30 – 22.00"], "2026-12-16");
    expect(party.showings).toEqual([
      { date: "2027-02-05", span: { start: "16:30", end: "19:00" }, label: "For 1.-3. klasse" },
      { date: "2027-02-05", span: { start: "19:30", end: "22:00" }, label: "For 4.-6. klasse" },
    ]);
  });

  test("a list of dates with its year last; a day with fewer showings than programmes has no hour", () => {
    const lines = [
      "Der er to arrangementer pr. dato: 3. januar og 7. februar 2031", "Der er et arrangement pr. dato: 7. marts 2031",
      "Arrangement 1", "16:30-16:50: Ankomst", "17:00-18:00: Yoga", "18:00-19:30: Gus", "Arrangement 2", "18:00-18:20: Ankomst", "19:30-21:00: Gus",
    ];
    expect(days(lines)).toEqual([
      ["2031-01-03", "16:30", "19:30"], ["2031-01-03", "18:00", "21:00"], ["2031-02-07", "16:30", "19:30"], ["2031-02-07", "18:00", "21:00"], ["2031-03-07", null, null],
    ]);
  });

  test("a date that is not the event's is none: a deadline, a sale, a closing; nor is a month without a day", () => {
    expect(days(["Billetsalget åbner 1. december 2030.", "Tilmeld dig senest 3. januar 2031.", "Vi har lukket 24. december.", "Lørdag d. marts 2031 kl. 17-20"])).toEqual([]);
    expect(when(["Vi har åbent hver dag.", "Hver morgen er der kaffe."]).weekly).toEqual([]);
    expect(when(["Hver tirsdag er der gus."]).weekly).toEqual([{ weekday: 2, spans: [] }]);
    expect(["16/1 kl. 18", "16. jan. kl. 18", "bane 1/2 er lukket", "16. januar kl. 18"].map((l) => hasOtherDate([l]))).toEqual([true, true, false, false]);
  });

  test("the days a hall keeps other hours", () => {
    expect([...specialDays(["24.-26. december LUKKET", "27.-28. december kl. 9-17", "1. januar LUKKET", "5. januar er der stævne", "Mandag kl. 6-20"].map(plain), "2030-12-10")]).toEqual([
      ["2030-12-24", null], ["2030-12-25", null], ["2030-12-26", null], ["2030-12-27", "17:00"], ["2030-12-28", "17:00"], ["2031-01-01", null],
    ]);
  });
});

test("which pages are of events, price and age", () => {
  const paths = [
    GUS, "/skoejtebaner/rink/events-paa-skoejtebanen/isdisco", "/svoemmehaller/hal/boernefoedselsdag-og-pool-party/pool-party", "/svoemmehaller/hal/boernefoedselsdag-og-pool-party/hold-boernefoedselsdag",
    "/svoemmehaller/hal/saunagus-paa-hal/tirsdagsgus", "/svoemmehaller/hal/aktiviteter/babysvoemning", `${SPANIEN}/arrangementer-i-badeanstalten-spanien`, HOURS,
  ];
  expect(eventPages(paths).map((a) => a.page)).toEqual(["ugens-gus", "isdisco", "pool-party", "tirsdagsgus"]);
  expect(hoursOf(paths, eventPages(paths)[0]!)).toEqual({ kind: "svoemmehaller", place: "badeanstalten-spanien", page: "aabningstider" });
  expect(hoursOf(paths, eventPages(paths)[1]!)).toBeNull();
  expect(priceOf(["Det er gratis at kigge."])).toEqual({ priceDKK: null, free: null, priceText: null });
  expect([ageOf(["for personer 15+"]), ageOf(["et tilbud, hvor alle over 15 år kan deltage"]), ageOf(["Børn under 15 år skal følges"])]).toEqual([15, 15, null]);
});
