import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import eventList from "../src/commands/event-list";
import { placeOf, priceOf, timing, whenOf } from "../src/lib/events";
import { Client } from "../src/runtime/call";
import site from "../src/site";
import { failure, fakeFetch, html, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => {
  home = tempHome();
  timing.pauseMs = 0;
});
afterEach(() => home.cleanup());

const HOUSE = "Planted Hus, Fiolstræde 4, 1171 København K Lokale: Festsalen, 1. sal";
type Talk = { slug: string; title?: string; start?: string; end?: string; place?: string; label?: string; price?: string; subject?: string; subtitle?: string };
const card = (t: Talk) => `<div class="col"><a href="/program/${t.subject ?? "samfund"}/${t.slug}" class="card d-flex"><div class="card-title"><h3>${t.title ?? "Planted talk"}</h3>${t.subtitle ? `<p>${t.subtitle}</p>` : ""}</div>
  <div class="stock-label">${t.label ? `<span> ${t.label} </span>` : ""}</div><div class="card-body"><ul class="list-unstyled"><li><span class="property-name">Hold: </span>1</li>
  <li><span class="property-name">Startdato: </span><span class="text-capitalize">tirsdag</span> d. ${t.start ?? "8. januar 2030 kl. 17:15 - 19:00"}</li><li><span class="property-name">Slutdato: </span><span>tirsdag</span> d. ${t.end ?? "8. januar 2030"}</li>
  <li><span class="property-name">Sted: </span>${t.place ?? HOUSE}</li><li><span class="property-name">Pris: </span>${t.price ?? "Kr. 200,-"}</li></ul></div></a></div>`;
/** The site: its programme, 30 cards a page, and each talk's page. */
const run = async (talks: Talk[], args: Record<string, unknown>, o: { talkPage?: (path: string) => string; says?: number } = {}) => {
  const f = fakeFetch(({ url }) => {
    const u = new URL(url);
    if (u.pathname !== "/program") return html(o.talkPage?.(u.pathname) ?? '<!doctype html><html><body><div class="course-page"><div class="prose"><p>Ved en forsker</p><p>The text.</p></div></div></body></html>');
    const p = Number(u.searchParams.get("p"));
    const shown = talks.slice(p * 30, p * 30 + 30);
    const list = shown.length ? `<div class="row course-list">${shown.map(card).join("")}</div>` : "<p>Ingen kurser fundet.</p>";
    return html(`<!doctype html><html><body><div id="courselist"><p class="h5">Viser ${o.says ?? shown.length} ud af ${talks.length} hold</p>${list}</div></body></html>`);
  });
  const c = new Client(site, makeDeps(f.fetch, home.dir).deps, { confirm: false });
  const out = (await eventList.run((eventList.args as any).parse(args), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} })) as any;
  return { out, calls: f.calls.map((c) => decodeURIComponent(c.url.replace("https://www.fukbh.dk", ""))), raw: f.calls };
};
const PERIOD = { from: "2030-01-01", to: "2030-01-31" };

test("whenOf: once is a start and an end on one day", () => {
  const at = (start: string, end: string) => whenOf({ url: "", title: "", subtitle: null, label: null, facts: [`Startdato: ${start}`, `Slutdato: ${end}`] });
  expect(at("tirsdag d. 8. januar 2030 kl. 17:15 - 19:00", "tirsdag d. 8. januar 2030")).toEqual({ date: "2030-01-08", time: "17:15", endTime: "19:00" });
  expect(at("tirsdag d. 8. januar 2030 kl. 17:15 - 19:00", "tirsdag d. 29. januar 2030")).toBe("course");
  for (const [start, end] of [["tirsdag d. 8. januar 2030", "tirsdag d. 8. januar 2030"], ["d. 31. februar 2030 kl. 17:15 - 19:00", "d. 31. februar 2030"], ["snart", "snart"], ["d. 8. januar 2030 kl. 17:15 - 19:00", ""]] as const) expect(at(start, end)).toBeNull();
});

describe("placeOf", () => {
  test("a house, its street and its room", () => {
    expect(placeOf("Planted Folkeuniversitet, Læderstræde 34, 2., 1201 Kbh. K Lokale: Auditoriet (2. sal)")).toEqual({ venue: "Planted Folkeuniversitet", address: "Læderstræde 34, 1201 København K", room: "Auditoriet (2. sal)" });
    expect(placeOf("CBS - Frederiksberg St. (Metro), Solbjerg Plads 3, 2000 Frederiksberg Lokale: S12, stuen (KPMG)")).toEqual({ venue: "CBS", address: "Solbjerg Plads 3, 2000 Frederiksberg", room: "S12, stuen (KPMG)" });
    expect(placeOf("Riddersalen, Allegade 7-9, 2000 Frederiksberg")).toEqual({ venue: "Riddersalen", address: "Allegade 7-9, 2000 Frederiksberg", room: null });
    expect(placeOf("Planted Teater, Østerfælled Torv 37, 2100 Kbh Ø")?.valueOf()).toMatchObject({ address: "Østerfælled Torv 37, 2100 København Ø" });
    expect(placeOf("Konservatoriet, Julius Thomsens Gade 1, 1970 Frederiksberg Mødested: Foyeren")).toMatchObject({ address: "Julius Thomsens Gade 1, 1970 Frederiksberg", room: "Foyeren" });
  });
  test("a house written with no comma before its street", () => {
    expect(placeOf("Biblioteket i Fiolstræde Fiolstræde 1, 1171 København K Lokale: Salen")).toEqual({ venue: "Biblioteket i Fiolstræde", address: "Fiolstræde 1, 1171 København K", room: "Salen" });
  });
  test("other towns and online are elsewhere", () => {
    for (const place of ["DTU, bygning 303A, Matematiktorvet, 2800 Kgs. Lyngby Lokale: AUD 45", "DTU, Bygning 112 Brovej, 2800 Kgs. Lyngby. Mødested: Mødes foran", "DTU, bygning 116 Bygningstorvet Mødested: Mødes foran", "Slotsbio, Frederiksværksgade 11C, 3400 Hillerød Lokale: Salen", "Online", "Zoom Lokale: link sendes"]) expect(placeOf(place)).toBe("elsewhere");
  });
  test("a city walk has where it starts and no address; anything else with no postcode cannot be told", () => {
    expect(placeOf("Byvandring, Lokale: Rådhuspladsen, Foran Rådhuset")).toEqual({ venue: "Rådhuspladsen, Foran Rådhuset", address: null, room: null });
    expect(placeOf("Byvandring, Mødested: Lygten 39-41, mejeriet")).toMatchObject({ venue: "Lygten 39-41, mejeriet", address: null });
    expect(placeOf("Byvandring, Mødested: Den gule bro ved Jægerborg Station")).toBe("elsewhere");
    expect(placeOf("Byvandring, Mødested: Jægersborggade 1")).toMatchObject({ venue: "Jægersborggade 1" });
    for (const place of ["Byvandring", "Oplyses senere", "Planted Hus, 1171 København K", null]) expect(placeOf(place)).toBeNull();
  });
});

test("priceOf", () => {
  expect(priceOf("Kr. 1.200,-")).toEqual({ priceDKK: 1200, free: false, priceText: "Kr. 1.200,-" });
  expect(priceOf("Kr. 0,-")).toEqual({ priceDKK: 0, free: true, priceText: "Gratis" });
  expect(priceOf("Oplyses")).toEqual({ priceDKK: null, free: null, priceText: "Oplyses" });
  expect(priceOf(null)).toEqual({ priceDKK: null, free: null, priceText: null });
});

describe("event list", () => {
  test("a talk with its text, asked for by its months, saying what it is", async () => {
    const { out, calls, raw } = await run([{ slug: "planted", title: "Planted  talk", subtitle: "Its line", subject: "historie/historie", label: "Få pladser tilbage" }], PERIOD);
    expect(calls).toEqual(["/program?month=1&sort=startdate&p=0", "/program/historie/historie/planted"]);
    for (const c of raw) expect(c.headers["user-agent"]).toStartWith("hvaskerder ");
    expect(out).toMatchObject({ total: 1, complete: true, unreadable: 0 });
    expect(out.events).toEqual([
      {
        id: "planted", title: "Planted talk", subject: "historie", date: "2030-01-08", time: "17:15", endTime: "19:00", venue: "Planted Hus", address: "Fiolstræde 4, 1171 København K", area: "kbh",
        priceDKK: 200, free: false, priceText: "Kr. 200,-", soldOut: null, cancelled: false, url: "https://www.fukbh.dk/program/historie/historie/planted", description: "Its line\nVed en forsker\nThe text.\nLokale: Festsalen, 1. sal",
      },
    ]);
  });

  test("courses, weeks, other towns and other days are left out with no page asked for; a walk has no address", async () => {
    const { out, calls } = await run(
      [{ slug: "course", end: "29. januar 2030" }, { slug: "town", place: "Slotsbio, Gade 1, 3400 Hillerød" }, { slug: "later", start: "9. februar 2030 kl. 17:15 - 19:00", end: "9. februar 2030" }, { slug: "walk", place: "Byvandring, Mødested: Rådhuspladsen" }],
      PERIOD,
    );
    expect(calls).toEqual(["/program?month=1&sort=startdate&p=0", "/program/samfund/walk"]);
    expect(out).toMatchObject({ total: 1, complete: true, unreadable: 0, events: [{ id: "walk", venue: "Rådhuspladsen", address: null, area: null }] });
  });

  test("every page of the months is read, whatever their order", async () => {
    const talks = Array.from({ length: 61 }, (_, i) => ({ slug: `t${i}`, start: `${i === 60 ? 2 : 20}. januar 2030 kl. 17:15 - 19:00`, end: `${i === 60 ? 2 : 20}. januar 2030` }));
    const { out, calls } = await run(talks, { from: "2030-01-02", to: "2030-01-02" });
    expect(calls).toEqual([0, 1, 2].map((p) => `/program?month=1&sort=startdate&p=${p}`).concat("/program/samfund/t60"));
    expect(out).toMatchObject({ total: 1, complete: true, events: [{ id: "t60" }] });
  });

  test("the months of a period, over New Year too, and none for a whole year", async () => {
    const asked = async (from: string, to: string) => (await run([], { from, to })).calls[0];
    expect(await asked("2029-12-28", "2030-02-03")).toBe("/program?month=12&month=1&month=2&sort=startdate&p=0");
    expect(await asked("2029-12-28", "2030-12-01")).toBe("/program?sort=startdate&p=0");
  });

  test("sold out by its label, cancelled ones only when asked for, soonest first, words searched for", async () => {
    const talks = [
      { slug: "wait", label: "Venteliste" }, { slug: "full", label: "Udsolgt – ekstra hold oprettet" }, { slug: "shut", label: "Lukket for tilmelding" },
      { slug: "off", title: "AFLYST: Planted" }, { slug: "first", title: "Tidlig", start: "2. januar 2030 kl. 10:00 - 12:00", end: "2. januar 2030" },
    ];
    const rows = async (a: object) => (await run(talks, { ...PERIOD, ...a })).out;
    expect((await rows({})).events.map((e: any) => [e.id, e.soldOut])).toEqual([["first", null], ["wait", true], ["full", true], ["shut", true]]);
    expect((await rows({ includeCancelled: true, query: "aflyst" })).events).toMatchObject([{ id: "off", cancelled: true }]);
    expect(await rows({ limit: 2 })).toMatchObject({ total: 4, complete: false, events: [{ id: "first" }, {}] });
  });

  test("a month with nothing is a whole answer; an unreadable talk is not", async () => {
    expect((await run([], PERIOD)).out).toMatchObject({ events: [], complete: true, unreadable: 0 });
    expect((await run([{ slug: "a" }, { slug: "b", start: "snart" }], PERIOD)).out).toMatchObject({ total: 1, unreadable: 1, complete: false });
    expect((await run([{ slug: "a" }, { slug: "b", place: "Oplyses senere" }], PERIOD)).out).toMatchObject({ total: 1, unreadable: 1, complete: false });
  });

  test("Drift: fewer cards than the page says it shows, and no talk's text can be read; one odd page only lacks its text", async () => {
    expect((await failure(run([{ slug: "a" }], PERIOD, { says: 30 }))).kind).toBe("drift");
    const odd = "<!doctype html><html><body></body></html>";
    expect((await failure(run([{ slug: "a" }], PERIOD, { talkPage: () => odd }))).kind).toBe("drift");
    const { out } = await run([{ slug: "a" }, { slug: "b" }], PERIOD, { talkPage: (p) => (p.endsWith("/a") ? odd : '<!doctype html><html><body><div class="course-page"><div class="prose">Text</div></div></body></html>') });
    expect(out.events.map((e: any) => e.description)).toEqual(["Lokale: Festsalen, 1. sal", "Text\nLokale: Festsalen, 1. sal"]);
  });
});
