import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { discosOf } from "../src/lib/disco";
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
const ICE = "/skoejtehal-og-skoejtebane/aarhus-skoejtehal";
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

/** The site, by path; a number is a status. Its ice hall has opening hours without a disco, unless told otherwise. */
const run = async (given: Record<string, string | number>, args: Record<string, unknown>) => {
  const pages: Record<string, string | number> = { [`${ICE}/aabningstider`]: page({ title: "Skøjtehallens åbningstider", lines: ["Lørdag: kl. 12.15-15.15"] }), ...given };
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
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual(["/sitemapxml", NIGHT, "/nyheder/2030/arrangementer/x", `${ICE}/aabningstider`]);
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
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual(["/sitemapxml", GUS, HOURS, `${ICE}/aabningstider`]);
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
    // said in the text, not that it may happen
    const said = async (...lines: string[]) => (await run({ [NIGHT]: page({ lines: ["2. januar 2031 kl. 17.", ...lines] }) }, { from: "2031-01-02", includeCancelled: true })).out.events.map((e: any) => e.cancelled);
    expect([await said("Aftenen er desværre aflyst."), await said("Aftenen er udskudt til den 9. januar 2031 kl. 17."), await said("Hvis aftenen bliver aflyst, får du pengene tilbage.")]).toEqual([[true], [true], [false]]);
    expect((await run({ [NIGHT]: page({ lead: "UDSOLGT", lines: ["2. januar 2031 kl. 17"] }) }, { from: "2031-01-02" })).out.events).toMatchObject([{ soldOut: true }]);
  });

  test("a weekly one is off on the days its page excepts, and not there twice on one it names", async () => {
    const dates = async (...lines: string[]) => {
      const { out } = await run({ [GUS]: page({ title: "Tirsdagsgus", lines: ["Hver tirsdag kl. 18.00-19.30.", ...lines] }), [HOURS]: OPEN }, { from: "2031-01-06", to: "2031-02-16" });
      return [out.events.map((e: any) => e.date.slice(5)).join(" "), out.complete];
    };
    expect(await dates()).toEqual(["01-07 01-14 01-21 01-28 02-04 02-11", true]);
    expect(await dates("Dog ikke den 14. januar.")).toEqual(["01-07 01-21 01-28 02-04 02-11", true]);
    expect(await dates("OBS: Tirsdag den 14. januar kl. 18 er aflyst.", "Ingen gus i uge 7 og 5.")).toEqual(["01-07 01-21 02-04", true]);
    expect(await dates("Vi holder pause fra 14. januar til og med 4. februar.")).toEqual(["01-07 02-11", true]);
    expect(await dates("Næste gang er tirsdag den 14. januar.")).toEqual(["01-07 01-14 01-21 01-28 02-04 02-11", true]);
    expect(await dates("Tirsdagsgus er aflyst indtil videre.")).toEqual(["", true]);
    // what is no exception, and a rule that begins or ends
    expect(await dates("Gå ikke glip af TemaGus den 14. januar kl. 18.", "Vi er klar igen den 7. januar efter ferien.")).toEqual(["01-07 01-14 01-21 01-28 02-04 02-11", true]);
    expect(await dates("Du kan ikke få pengene tilbage den sidste uge.")).toEqual(["01-07 01-14 01-21 01-28 02-04 02-11", true]);
    const rule = async (line: string) => (await run({ [GUS]: page({ lines: [line] }) }, { from: "2031-01-06", to: "2031-02-16" })).out.events.map((e: any) => e.date.slice(5)).join(" ");
    expect(await rule("Hver tirsdag kl. 18 fra den 28. januar.")).toBe("01-28 02-04 02-11");
    expect(await rule("Hver tirsdag kl. 18 frem til den 21. januar, dog ikke den 14. januar.")).toBe("01-07 01-21");
    // an exception that is no date is counted, so that nobody takes the list for whole
    expect(await dates("Der er ikke gus i skolernes ferier.")).toEqual(["01-07 01-14 01-21 01-28 02-04 02-11", false]);
    const off = await run({ [GUS]: page({ lines: ["Hver tirsdag kl. 18, undtagen 7. januar 2031."] }) }, { from: "2031-01-07", includeCancelled: true });
    expect(off.out.events).toMatchObject([{ time: "18:00", cancelled: true }]);
  });

  test("the discos of the ice hall, from its opening hours: hours, age and price of each kind, not on a day it is shut", async () => {
    const hours = page({
      title: "Skøjtehallens åbningstider",
      lines: [
        "Skøjtehallen er lukket d. 11. januar 2031 pga. stævne.", "Lørdag: kl. 12.15-15.15", "24.-26. december: LUKKET", "Datoer for isdisco", "Fredags-isdisco", "Der er Fredags-isdisco i følgende tidsrum:", "kl. 17.30-19.30 familiedisco",
        "kl. 20.00-22.30 isdisco for alle fra 12 år.", "Billetsalg åbner kl. 17.15.", "Datoer for fredags-isdisco:", "20. december 2030", "3. januar 2031", "Lørdags-isdisco", "Lørdagsdisco er i tidsrummet 19.30-22.30. Billetsalg åbner 19.15.",
        "Datoer for lørdags-isdisco:", "4. januar 2031", "11. januar 2031", "Bemærkninger", "Alle skal betale entré for at komme ind til isdisco.",
      ],
    });
    const prices = page({ title: "Priser", lines: ["Voksen (26-66 år) 57 kr.", "Isdisco: 95 kr. - alle skal betale entré.", "Skøjteleje", "52 kr. pr. par."] });
    const pages = { [NIGHT]: page({ lines: ["2. januar 2030 kl. 17"] }), [`${ICE}/aabningstider`]: hours, [`${ICE}/priser-for-entre`]: prices };
    const { out } = await run(pages, { from: "2031-01-01", to: "2031-01-14" });
    expect(out).toMatchObject({ complete: true, unreadable: 0 });
    expect(out.events.map((e: any) => [e.date, e.time, e.endTime, e.title, e.ageFrom])).toEqual([
      ["2031-01-03", "17:30", "19:30", "Fredags-isdisco: familiedisco", null], ["2031-01-03", "20:00", "22:30", "Fredags-isdisco", 12], ["2031-01-04", "19:30", "22:30", "Lørdags-isdisco", null],
    ]);
    expect(out.events[0]).toMatchObject({
      id: "aarhus-skoejtehal-isdisco-2031-01-03-1730", venue: "Aarhus Skøjtehal", address: "Gøteborg Allé 15, 8200 Aarhus N", priceDKK: 95, free: false, priceText: "95 kr.", url: `https://vigirbyenpuls.dk${ICE}/aabningstider`,
      description: "Der er Fredags-isdisco i følgende tidsrum:\nkl. 17.30-19.30 familiedisco\nkl. 20.00-22.30 isdisco for alle fra 12 år.\nBilletsalg åbner kl. 17.15.\nAlle skal betale entré for at komme ind til isdisco.",
    });
    // without its prices the disco stays, without one; without its opening hours, or with its dates in another form, the list is not whole
    expect((await run({ ...pages, [`${ICE}/priser-for-entre`]: 404 }, { from: "2031-01-04" })).out).toMatchObject({ events: [{ time: "19:30", priceDKK: null, free: null }], complete: false });
    expect((await run({ ...pages, [`${ICE}/aabningstider`]: 404 }, { from: "2031-01-04" })).out).toMatchObject({ events: [], unreadable: 1, complete: false });
    const at = { kind: "k", place: "p", page: "x" };
    expect(discosOf(at, ["Fredags-isdisco", "Datoer:", "Fredag d. 3/1"], "2030-12-10", "2031-01-01", "2031-01-31")).toEqual({ rows: [], unread: true });
    expect(discosOf(at, ["Skøjtehallen er lukket for sæsonen.", "Isdisco er for alle."], "2030-12-10", "2031-01-01", "2031-01-31")).toEqual({ rows: [], unread: false });
  });

  test("not complete: a page that is gone, opening hours that are, a date in another form, the limit, and a period that has begun", async () => {
    const dated = page({ lines: ["2. januar 2031 kl. 17"] });
    expect((await run({ [GUS]: 404, [NIGHT]: dated }, { from: "2031-01-02" })).out).toMatchObject({ events: [{ time: "17:00" }], unreadable: 1, complete: false });
    // without its opening hours nothing says the hall is open
    expect((await run({ [GUS]: WEEKLY, [HOURS]: 404 }, { from: "2031-01-02" })).out).toMatchObject({ events: [], unreadable: 1, complete: false });
    for (const other of ["Torsdag 2/1 kl. 18", "Torsdage kl. 18.00-19.30", "Hver anden torsdag kl. 18", "Hver torsdag i lige uger kl. 18"]) {
      expect((await run({ [GUS]: page({ lines: [other] }), [NIGHT]: dated }, { from: "2031-01-02" })).out).toMatchObject({ events: [{ time: "17:00" }], unreadable: 1, complete: false });
    }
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
    expect(days(["Tilmeld dig senest den 3. januar kl. 12.", "Billetsalget åbner 1. december kl. 10."])).toEqual([]);
    expect(when(["Vi har åbent hver dag.", "Hver morgen er der kaffe."]).weekly).toEqual([]);
    expect(when(["Hver tirsdag er der gus."]).weekly).toEqual([{ weekday: 2, spans: [] }]);
    expect(["16/1 kl. 18", "16. jan. kl. 18", "bane 1/2 er lukket", "16. januar kl. 18"].map((l) => hasOtherDate([l]))).toEqual([true, true, false, false]);
  });

  test("a weekly rule's season is no showing, and one under way is this winter's", () => {
    const { weekly, season, showings } = when(["Fra 1. oktober til 30. april er der gus hver tirsdag kl. 18.", "Hver torsdag fra kl. 16-17."], "2030-12-10");
    expect(weekly).toEqual([{ weekday: 2, spans: [{ start: "18:00", end: null }] }, { weekday: 4, spans: [{ start: "16:00", end: "17:00" }] }]);
    expect([season, showings]).toEqual([{ from: "2030-10-01", to: "2031-04-30" }, []]);
  });

  test("the days a hall is shut: over the end of a month or a year, said in a sentence, not a part of it alone", () => {
    const shut = (...lines: string[]) => [...specialDays(lines.map(plain), "2030-12-10")].map(([d, closes]) => `${d.slice(2)} ${closes}`);
    const [first, ...rest] = shut("D. 24. december til og med 1. januar: LUKKET");
    expect([first, rest.length, rest.at(-1)]).toEqual(["30-12-24 null", 8, "31-01-01 null"]);
    expect(shut("28. december 2030 - 2. januar 2031 kl. 9-16")).toHaveLength(6);
    expect(shut("28. juni - 8. august: kl. 9-16").at(-1)).toBe("31-08-08 16:00");
    expect(shut("Svømmehallen er lukket d. 16. januar 2031 pga. stævne.", "6. + 7. april kl. 9-17", "13. til 14. maj kl. 9-17", "Skærtorsdag den 10. april: LUKKET", "Den 13. januar lukker vi kl. 16.")).toEqual(["31-01-16 null", "31-04-06 17:00", "31-04-07 17:00", "31-05-13 17:00", "31-05-14 17:00", "31-04-10 null", "31-01-13 16:00"]);
    expect(shut("Børnebassinet er lukket den 7. januar.", "Billetsalget lukker 7. januar kl. 15", "Åbningstider (3. oktober til 25. april) kl. 9-15")).toEqual([]);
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
