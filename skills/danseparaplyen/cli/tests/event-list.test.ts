import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import eventList from "../src/commands/event-list";
import { clock, leftOut, placeOf, priceOf, statusOf } from "../src/lib/events";
import site from "../src/site";
import { failure, fakeFetch, html, json, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => (home = tempHome()));
afterEach(() => home.cleanup());

const PAGE = `<!doctype html><html><body><script id="evcal_functions-js-extra">var evo_general_params = {"evo_ajax_url":"/?evo-ajax=%%endpoint%%","n":"planted-token","nonce":"other"};</script></body></html>`;
const at = (time: string) => Date.parse(time) / 1000;

type E = { id?: string; start?: string; end?: string; title?: string; name?: string; address?: string; by?: string; link?: string; status?: string; text?: string; card?: string };
const data = (e: E, i: number) => ({
  _ID: e.id ?? `${901 + i}_0`,
  unix_start: at(e.start ?? "2030-12-16T19:30+01:00"),
  unix_end: at(e.end ?? "2030-12-16T21:30+01:00"),
  event_title: "Planted",
  event_pmv: {
    _status: [e.status ?? "scheduled"], evcal_location_name: [e.name ?? "Folkestedet"], evcal_location: e.address === "" ? "" : [e.address ?? e.name ?? "Folkestedet"], evcal_organizer: [e.by ?? "Planted Dansere"],
    ife_facebook_event_id: [`70${i}`], ife_event_link: [e.link ?? `https://www.facebook.com/events/70${i}/`], evcal_org_contact: [null], _edata: "",
  },
});
// The markup of an event's card in the calendar's answer, as captured.
const card = (e: E, i: number) =>
  e.card ?? `<div id="event_${e.id ?? `${901 + i}_0`}" class="eventon_list_event evo_eventtop scheduled  event" data-event_id="${901 + i}"><div class="evo_event_schema" style="display:none"><a itemprop='url'  href='https://danseparaplyen.dk/events/planted-${901 + i}/'></a></div>
  <p class="desc_trig_outter"><a class="desc_trig"><span class='evoet_title evcal_desc2 evcal_event_title ' itemprop='name'>${e.title ?? "Planted Practice"}</span></a></p>
  <div class='event_description evcal_eventcard '><div class="eventon_full_description"><h3>Event Details</h3><div class="eventon_desc_in" itemprop="description">${e.text ?? "<p>Dans &amp; hygge.</p>"}</div></div></div></div>`;
const NONE = "<div class='eventon_list_event no_events'><p class='no_events' >No Events</p></div>";
const answer = (events: E[]) => json({ cal_def: {}, cals: { calendar: { sc: {}, json: events.map(data), html: events.length ? events.map(card).join("") : NONE } }, html: "" });

const run = async (events: E[] | Response, args: Record<string, unknown>) => {
  const f = fakeFetch((r) => (r.method === "GET" ? html(PAGE) : events instanceof Response ? events : answer(events)));
  const c = new Client(site, makeDeps(f.fetch, home.dir).deps, { confirm: false });
  const out = (await eventList.run((eventList.args as any).parse(args), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} })) as any;
  return { out, calls: f.calls };
};
const PERIOD = { from: "2030-12-15", to: "2030-12-28" };
const titles = async (events: E[], args: object = {}) => (await run(events, { ...PERIOD, ...args })).out.events.map((e: any) => e.title);

describe("event list", () => {
  test("reads the page's token, then the whole period in one answer, saying what it is", async () => {
    const event = { title: "Mandag &#8211; <b>Practice</b>", text: "<p>Kære dansere,</p><p>Kom og dans.<br />This event is FREE.</p>" };
    const { out, calls } = await run([event], PERIOD);
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(["GET https://danseparaplyen.dk/kalender/", "POST https://danseparaplyen.dk/?evo-ajax=eventon_init_load"]);
    for (const c of calls) expect(c.headers["user-agent"]).toStartWith("hvaskerder ");
    expect(Object.fromEntries(new URLSearchParams(calls[1]!.body))).toEqual({
      nonce: "planted-token",
      "cals[calendar][sc][focus_start_date_range]": String(at("2030-12-14T22:00Z")),
      "cals[calendar][sc][focus_end_date_range]": String(at("2030-12-28T23:59:59Z")),
    });
    expect(out).toMatchObject({ total: 1, complete: true, unreadable: 0 });
    expect(out.events).toEqual([
      {
        id: "901_0", title: "Mandag – Practice", date: "2030-12-16", time: "19:30", endTime: "21:30", venue: "Folkestedet", address: "Carl Blochs Gade 28, 8000 Aarhus C", area: "aarhus", organiser: "Planted Dansere",
        priceDKK: 0, free: true, priceText: "This event is FREE.", ageFrom: null, soldOut: null, cancelled: false, url: "https://danseparaplyen.dk/events/planted-901/", facebookUrl: "https://www.facebook.com/events/700/", ticketUrl: null,
        description: "Kære dansere,\nKom og dans.\nThis event is FREE.",
      },
    ]);
  });

  test("soonest first, each on its first day only: what began before the period or comes after it is left out", async () => {
    const events = [
      { title: "Late", start: "2030-12-20T20:00+01:00", end: "2030-12-21T01:00+01:00" }, { title: "Just past midnight", start: "2030-12-15T00:30+01:00", end: "2030-12-15T01:30+01:00" },
      { title: "Still on", start: "2030-12-14T19:00+01:00", end: "2030-12-16T12:00+01:00" }, { title: "Next day", start: "2030-12-29T00:30+01:00", end: "2030-12-29T01:30+01:00" }, { title: "Festival", start: "2030-12-20T19:00+01:00", end: "2030-12-22T22:00+01:00" },
    ];
    expect((await run(events, PERIOD)).out.events.map((e: any) => [e.date, e.time, e.endTime, e.title])).toEqual([
      ["2030-12-15", "00:30", "01:30", "Just past midnight"], ["2030-12-20", "19:00", null, "Festival"], ["2030-12-20", "20:00", "01:00", "Late"],
    ]);
  });

  test("only what is in Aarhus and what one can come to on the day", async () => {
    const events = [
      { title: "Balkan" }, { title: "Salsa", name: "Islands Brygge 18, 2300 Copenhagen, Denmark" }, { title: "Ukendt", name: "Planted Forsamlingshus" }, { title: "AUDITION | Planted" },
      { title: "Shuffle-kursus Uge 4 - 9" }, { title: "Bal", name: "Planted Allé 15, 8000 Aarhus C, Danmark" },
    ];
    expect(await titles(events)).toEqual(["Balkan", "Bal"]);
  });

  test("a ticket shop's link is the ticket link; the place's name stands in for a missing address; the age", async () => {
    const { out } = await run([{ link: "https://buy.example/planted", name: "Plantedgade 1G, 8000 Aarhus", address: "", text: "<p>For kvinder over 18 år.</p>" }], PERIOD);
    expect(out.events[0]).toMatchObject({ venue: null, address: "Plantedgade 1G, 8000 Aarhus", ticketUrl: "https://buy.example/planted", facebookUrl: "https://www.facebook.com/events/700/", ageFrom: 18, priceDKK: null, free: null, priceText: null });
  });

  test("sold out leaves the title; cancelled ones, by their title or their status, come only with --include-cancelled", async () => {
    const events = [{ title: "UDSOLGT &#8211; A" }, { title: "B (AFLYST)" }, { title: "C", status: "cancelled" }];
    const rows = async (a: object) => (await run(events, { ...PERIOD, ...a })).out.events.map((e: any) => [e.title, e.soldOut, e.cancelled]);
    expect(await rows({})).toEqual([["A", true, false]]);
    expect(await rows({ includeCancelled: true })).toEqual([["A", true, false], ["B", null, true], ["C", null, true]]);
  });

  test("no events in the period is a whole answer", async () => {
    expect((await run([], PERIOD)).out).toMatchObject({ events: [], total: 0, complete: true, unreadable: 0 });
  });

  test("not complete: an event of the period with no card, the limit, and today in the period", async () => {
    expect((await run([{}, { card: "<div></div>" }], PERIOD)).out).toMatchObject({ total: 1, unreadable: 1, complete: false });
    expect((await run([{}, { card: "<div></div>", start: "2030-12-30T19:00+01:00" }], PERIOD)).out).toMatchObject({ total: 1, unreadable: 0, complete: true });
    const cut = (await run([{}, {}], { ...PERIOD, limit: 1 })).out;
    expect([cut.total, cut.events.length, cut.complete]).toEqual([2, 1, false]);
    expect((await run([{}], { to: "2030-12-31" })).out).toMatchObject({ total: 1, complete: false });
  });

  test("a refused token and cards of another shape are Drift", async () => {
    expect((await failure(run(json({ status: "bad", msg: "Nonce validation failed" }), PERIOD))).kind).toBe("drift");
    expect((await failure(run([{ card: "<div class='new'>Planted</div>" }], PERIOD))).kind).toBe("drift");
  });

  test("bad input fails before any request", async () => {
    expect((eventList.args as any).safeParse({ from: "2030-02-30" }).success).toBe(false);
    expect((await failure(run([], { from: "2030-12-02", to: "2030-12-01" }))).kind).toBe("input");
  });
});

test("times are Copenhagen's, summer and winter", () => {
  expect([clock(at("2030-07-01T17:00Z")), clock(at("2030-12-31T23:30Z"))]).toEqual([{ date: "2030-07-01", time: "19:00" }, { date: "2031-01-01", time: "00:30" }]);
});

test("where it is: a house by its name or address, a postcode, a town, or Aarhus in the title, the organiser or an address in the text", () => {
  const place = (name: string, title = "Bal", by = "Planted", text = "") => placeOf(data({ name, by }, 0) as any, title, text);
  const folkestedet = { venue: "Folkestedet", address: "Carl Blochs Gade 28, 8000 Aarhus C" };
  expect([place("Folkestedet"), place("Carl Blochs Gade 28, Aarhus, Denmark"), place("Aarhus", "Bal på Folkestedet")]).toEqual([folkestedet, folkestedet, folkestedet]);
  expect(place("Brobjergskolen, Entrance 1G")).toMatchObject({ venue: "Brobjergskolen" });
  expect(place("Det Plantede Hus, Plantvej 80, 8270 Højbjerg Aarhus")).toEqual({ venue: "Det Plantede Hus", address: "Plantvej 80, 8270 Højbjerg Aarhus" });
  expect([place("Aarhus, Denmark"), place("", "Bal i Aarhus")]).toEqual([{ venue: null, address: null }, { venue: null, address: null }]);
  const salen = { venue: "Salen", address: null };
  expect([place("Salen", "Nordisk Dans Aarhus"), place("Salen", "Bal", "Swing Århus"), place("Salen", "Bal", "Planted", "Vi ses på Plantgade 3, 8220 Brabrand")]).toEqual([salen, salen, salen]);
  for (const name of ["Plantvei 30, 8006 Bodø, Norway", "Plantvei 30, 4621 Kristiansand, Norway", "Enebærvej 4, 4560 Vig", "Strandskolen, Plantvej 1, 2690 Karlslunde", "Elværket, Horsens"]) expect([name, place(name)]).toEqual([name, null]);
  expect(place("Salen", "Bal", "Planted", "Et orkester fra Aarhus")).toBeNull();
});

test("the price as the text says it", () => {
  const price = (...lines: string[]) => Object.values(priceOf(lines, false));
  expect(price("Kom og dans!", "One-time visit: 50 kr.", "Yearly membership: 400")).toEqual([50, false, "One-time visit: 50 kr."]);
  expect(price("Pris: 300kr. Medlemmer får 20% rabat")).toEqual([300, false, "Pris: 300kr. Medlemmer får 20% rabat"]);
  expect(price("PRIS", "185 kr. inkl bobler")).toEqual([185, false, "185 kr. inkl bobler"]);
  expect(price("Price: 1.200 kr. //")).toEqual([1200, false, "Price: 1.200 kr."]);
  expect(price("Everyone is welcome, and there’s no entrance fee! See you.", "Practice is FREE.", "The annual membership fee is", "only 50 kr:")).toEqual([0, true, "Practice is FREE."]);
  expect(price("🎟 Entré: Gratis!")).toEqual([0, true, "Entré: Gratis!"]);
  expect(price("– 🎟 Free but please order a drink 🍺 (mandatory).")).toEqual([null, null, "Free but please order a drink 🍺 (mandatory)."]);
  expect(price(`Pris: 80 kr. ${"Tag en ven med. ".repeat(20)}`)[2]).toMatch(/^Pris: 80 kr\. .{80,107} …$/);
  expect(price("Feel free to bring knee pads.", "Der er gratis parkering.", "Free of worries")).toEqual([null, null, null]);
  expect(Object.values(priceOf(["Price: 2400 kr."], true))).toEqual([null, false, "Price: 2400 kr."]);
});

test("left out: an audition, a general meeting, a course of several meetings, a workshop of several days", () => {
  for (const [title, text, days] of [
    ["AUDITION | Planted", "", false], ["Generalforsamling og gratis workshops", "", false], ["Hoop dance BEGYNDERKURSUS", "5-ugers kursus", false], ["Weekend workshop with Planted", "", true], ["Planted Intensive", "", true],
  ] as const) expect([title, leftOut(title, text, days)]).toEqual([title, true]);
  for (const [title, text, days] of [
    ["Cha-cha-cha workshop", "", false], ["Introkursus", "En aften for nye", false], ["Mini Blues Festival", "Three days of workshops", true], ["End-of-Year workshop", "It is possible to participate on Sunday evening only", true],
  ] as const) expect([title, leftOut(title, text, days)]).toEqual([title, false]);
});

test("a status is a word of its own beside the title", () => {
  expect(statusOf("AFLYST: Planted Bal")).toEqual({ title: "Planted Bal", soldOut: null, cancelled: true });
  expect(statusOf("Planted Bal - udsolgt!")).toEqual({ title: "Planted Bal", soldOut: true, cancelled: false });
  for (const title of ["Planted Bal (næsten udsolgt)", "Planted Bal (Over 160 billetter er solgt)", "Aflystningen"]) expect(statusOf(title)).toEqual({ title, soldOut: null, cancelled: false });
});
