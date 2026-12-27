import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { aboutOf, timing, whenOf } from "../src/lib/events";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => (home = tempHome()));
afterEach(() => home.cleanup());
const real = { ...timing };
beforeAll(() => void (timing.pauseMs = 0));
afterAll(() => void Object.assign(timing, real));

type Fake = { id: string; from: string; to?: string; title: string; slug: string; cat: string; dates: [string, string][] };
/** One item as the list renders it: the event's first date shown, every date hidden with its id. */
const item = (f: Fake) => `
  <div class="occurrence-wrapper" data-from-time="${f.from}" data-to-time="${f.to ?? f.from}" occurrence-id="${f.id}">
    <div class="mb-3 event-list-item">
      <div class="hidden occurrence-dates">${f.dates.map(([id, t]) => `<span occurrence-id="${id}"><span>${t.split(" | ")[0]}</span> | ${t.split(" | ")[1]}</span>`).join("")}</div>
      <div class="row event-row"><div class="col-8 col-lg-9">
        <a href='/det-sker/${f.slug}'><h5><span>${f.title}</span></h5></a>
        <p class='replaceable-date small event-list-item-text mb-0'><span><span>${f.dates[0]![1].split(" | ")[0]}</span> | ${f.dates[0]![1].split(" | ")[1]}</span></p>
        <p class='small event-list-item-text mb-0'>${f.cat}</p>
        <p class="text-truncate">Kom og vær med. ...</p>
      </div></div>
    </div>
  </div>`;
const list = (items: Fake[], next?: string) =>
  html(`<!DOCTYPE html><html><body><main><div data-drupal-views-infinite-scroll-content-wrapper class="views-infinite-scroll-content-wrapper clearfix">${items.map(item).join("")}</div>
  ${next ? `<ul class="js-pager__items pager"><li class="pager__item"><a class="button" href="${next}" rel="next">Flere resultater</a></li></ul>` : ""}</main></body></html>`);
const detail = (facts: [string, string, string?][]) =>
  html(`<!DOCTYPE html><html><body><header><div class="col-lg-7">Header</div></header><article id="1"><div class="container"><div class="row mt-3">
  <div class="col-lg-7"><p><strong>Hele teksten.</strong></p><p>Bare mød op.</p></div>
  <div class="col-lg-5"><ul class="list-group">${facts.map(([l, v, a]) => `<li class="list-group-item"><p class="small mb-0">${l}</p><p class="mb-0"><strong>${a ? `<a href="${a}">${v}</a>` : v}</strong></p></li>`).join("")}</ul></div>
  </div></div></article><footer><ul class="list-group"><li class="list-group-item"><p class="small mb-0">Pris</p><p class="mb-0">99,-</p></li></ul></footer></body></html>`);
const html = (body: string) => new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } });

const APPS: Fake = { id: "11", from: "2031-01-08", title: "AppsCafé", slug: "appscafe", cat: "Hjælp og vejledning", dates: [["10", "Ons. 7. jan. | 10:00 - 12:00"], ["11", "Tors. 8. jan. | 13:00 - 15:00"], ["12", "Ons. 14. jan. | 10:00 - 12:00"]] };
const APPS_7: Fake = { ...APPS, id: "10", from: "2031-01-07" };
const APPS_14: Fake = { ...APPS, id: "12", from: "2031-01-14" };
/** Sold out, and ending past midnight in UTC: its start and end are two days in UTC. */
const NIGHT: Fake = { id: "60", from: "2031-01-08", to: "2031-01-09", title: "UDSOLGT - Natlæsning", slug: "nat", cat: "Litteratur", dates: [["60", "Tors. 8. jan. | 22:00 - 01:30"]] };
const CONCERT: Fake = { id: "20", from: "2031-01-09", title: "Robotten Ibber", slug: "ibber", cat: "Børn<span>,</span>\n Lyd og musik", dates: [["20", "Fre. 9. jan. | 11:00 - 12:00"]] };
const CANCELLED: Fake = { id: "30", from: "2031-01-09", title: "Aflyst: Lyt i mørket", slug: "lyt", cat: "Lyd og musik", dates: [["30", "Fre. 9. jan. | 13:00 - 14:00"]] };
const EXHIBITION: Fake = { id: "40", from: "2030-12-06", to: "2031-01-17", title: "Kalk", slug: "kalk", cat: "Udstilling", dates: [["40", "Lør. 7. dec. | 00:00 - 23:59"]] };
const DAYCARE: Fake = { id: "50", from: "2031-01-09", title: "Sangleg", slug: "sangleg", cat: "Dagtilbud", dates: [["50", "Fre. 9. jan. | 09:00 - 10:00"]] };
const PAGES = [list([EXHIBITION, APPS_7, APPS, NIGHT, CONCERT, DAYCARE], "?from=2031-01-08&to=2031-01-09&page=1"), list([CANCELLED, APPS_14])];

const run = async (args: Record<string, unknown>, pages = PAGES, pages2: Record<string, Response | (() => Response)> = {}) => {
  const f = fakeFetch((req) => {
    const url = new URL(req.url);
    if (url.pathname === "/alle-arrangementer") return pages[Number(url.searchParams.get("page") ?? 0)]!.clone();
    const own = pages2[url.pathname];
    if (own) return typeof own === "function" ? own() : own.clone();
    if (url.pathname === "/det-sker/ibber") return detail([["Arrangør", "Aarhus Bibliotekerne"], ["Pris", "20,-"], ["Bestil billet", "Billet her", "https://pretix.eu/aakb/x"], ["Sted", "Store Sal"]]);
    if (url.pathname.startsWith("/det-sker/")) return detail([["Arrangør", "Aarhus Bibliotekerne"], ["Pris", "Gratis"]]);
    return new Response("<html></html>", { status: 404, headers: { "content-type": "text/html" } });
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
const DAYS = { from: "2031-01-08", to: "2031-01-09" };

describe("event list", () => {
  test("reads every page of the list, each item's own date, and each event's page once", async () => {
    const { out, calls } = await run({ ...DAYS, includeCancelled: true });
    expect(calls.map((c) => c.url)).toEqual([
      "https://dokk1.dk/alle-arrangementer?from=2031-01-08&to=2031-01-09",
      "https://dokk1.dk/alle-arrangementer?from=2031-01-08&to=2031-01-09&page=1",
      "https://dokk1.dk/det-sker/appscafe",
      "https://dokk1.dk/det-sker/nat",
      "https://dokk1.dk/det-sker/ibber",
      "https://dokk1.dk/det-sker/lyt",
    ]);
    for (const c of calls) expect(new Headers(c.headers as any).get("user-agent")).toBe("hvaskerder (+https://github.com/hoaj/hvaskerder)");
    expect(out).toMatchObject({ complete: true, unreadable: 0 });
    expect(out.events[0]).toEqual({
      id: "11",
      title: "AppsCafé",
      date: "2031-01-08",
      // the list shows the first date's 10:00; the item's own date is 13:00
      time: "13:00",
      endTime: "15:00",
      venue: "Dokk1",
      address: "Hack Kampmanns Plads 2, 8000 Aarhus C",
      area: "aarhus",
      categories: ["Hjælp og vejledning"],
      priceDKK: 0,
      free: true,
      priceText: "Gratis",
      soldOut: false,
      cancelled: false,
      url: "https://dokk1.dk/det-sker/appscafe",
      ticketUrl: null,
      description: "Hele teksten.\nBare mød op.",
    });
    // the exhibition, the daycares' singing and the date outside the period are left out
    expect(out.events.slice(1).map((e: any) => [e.date, e.time, e.title, e.cancelled, e.priceDKK, e.ticketUrl, e.categories])).toEqual([
      ["2031-01-08", "22:00", "Natlæsning", false, 0, null, ["Litteratur"]],
      ["2031-01-09", "11:00", "Robotten Ibber", false, 20, "https://pretix.eu/aakb/x", ["Børn", "Lyd og musik"]],
      ["2031-01-09", "13:00", "Lyt i mørket", true, 0, null, ["Lyd og musik"]],
    ]);
  });

  test("cancelled events only on request", async () => {
    const { out } = await run(DAYS);
    expect(out.events.map((e: any) => [e.title, e.soldOut])).toEqual([["AppsCafé", false], ["Natlæsning", true], ["Robotten Ibber", false]]);
  });

  test("today, a period the site did not filter, a date that cannot be read and a cut list are not complete", async () => {
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
    expect((await run({ from: today })).out).toMatchObject({ complete: false });
    // nothing in the period: the site shows its default list from today, where an event of one date is outside it
    const { out, calls } = await run({ from: "2031-01-14" }, [list([APPS_7, CONCERT, APPS_14], "?page=1")]);
    expect(out).toMatchObject({ events: [], complete: false });
    expect(calls).toHaveLength(1);
    expect((await run(DAYS, [list([{ ...CONCERT, dates: [["20", "Fre. 9. jan."], ["21", "Fre. 9. jan. | 11:00"]] }, APPS])])).out).toMatchObject({ complete: false, unreadable: 1 });
    expect((await run({ ...DAYS, limit: 1 })).out).toMatchObject({ complete: false, events: [{}] });
    // a repeating event's dates before the period are no sign of it
    expect((await run({ from: "2031-01-14" }, [list([APPS_7, APPS, APPS_14])])).out).toMatchObject({ complete: true, events: [{ title: "AppsCafé", date: "2031-01-14" }] });
  });

  test("a page that never ends is cut, not followed for ever", async () => {
    const { out, calls } = await run(DAYS, Array.from({ length: 50 }, (_, i) => list([APPS], `?page=${i + 1}`)));
    expect(calls.filter((c) => c.url.includes("alle-arrangementer"))).toHaveLength(40);
    expect(out).toMatchObject({ complete: false, events: [{ title: "AppsCafé" }] });
  });

  test("a changed list is Drift; a changed event page costs its price and text alone", async () => {
    expect((await failure(run(DAYS, [html("<html><body><main>Ny side</main></body></html>")]))).kind).toBe("drift");
    // items none of which carries its own date
    expect((await failure(run(DAYS, [list([{ ...APPS, dates: [["99", "Ons. 7. jan. | 10:00 - 12:00"]] }])]))).kind).toBe("drift");
    const { out } = await run(DAYS, undefined, { "/det-sker/ibber": html("<html><body><article>Ny side</article></body></html>") });
    expect(out.events.find((e: any) => e.title === "Robotten Ibber")).toMatchObject({ priceDKK: null, priceText: null, description: "Kom og vær med." });
  });
});

test("a date's text, and the year nearest the item's start in UTC", () => {
  expect(whenOf("Lør. 2. jan. | 13:00 - 16:00", "2027-01-02")).toEqual({ date: "2027-01-02", time: "13:00", endTime: "16:00" });
  // the start in UTC is the day before, across the new year
  expect(whenOf("Fre. 1. jan. | 00:30 - 02:00", "2026-12-31")).toEqual({ date: "2027-01-01", time: "00:30", endTime: "02:00" });
  expect(whenOf("Tors. 7. jan. | 19:00", "2027-01-07")).toEqual({ date: "2027-01-07", time: "19:00", endTime: null });
  expect(whenOf("Tors. 7. jan. | 19:00", "2027-03-07")).toBeNull();
  expect(whenOf("Tors. 7. jan.", "2027-01-07")).toBeNull();
});

test("the price and ticket of an event's page", () => {
  const about = (price: string) => aboutOf([{ label: "Pris", value: price, link: null }], null);
  expect(about("Gratis")).toMatchObject({ free: true, priceDKK: 0 });
  expect(about("20,-")).toMatchObject({ free: false, priceDKK: 20, priceText: "20,-" });
  expect(about("75 kr.")).toMatchObject({ free: false, priceDKK: 75 });
  expect(about("Se billetsalg")).toMatchObject({ free: false, priceDKK: null, priceText: "Se billetsalg" });
  expect(about("1.200,-")).toMatchObject({ free: false, priceDKK: 1200 });
  expect(about("50-100 kr.")).toMatchObject({ free: false, priceDKK: 50 });
  expect(about("Gratis for børn, voksne 50,-")).toMatchObject({ free: false, priceDKK: 50 });
  expect(about("0,-")).toMatchObject({ free: true, priceDKK: 0 });
  expect(aboutOf([{ label: "Bestil billet", value: "Udsolgt", link: "/billet" }], [])).toMatchObject({ soldOut: true, ticketUrl: "https://dokk1.dk/billet", free: null, description: null });
});
