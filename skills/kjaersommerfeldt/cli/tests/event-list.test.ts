import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { dateOf } from "../src/lib/events";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => (home = tempHome()));
afterEach(() => home.cleanup());

const html = (body: string) => new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } });
const run = async (body: string, args: Record<string, unknown>) => {
  const f = fakeFetch(() => html(body));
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

const SHOP = "Kjær &amp; Sommerfeldt, Skovvejen 2A, 8000 Aarhus C";
type C = { id?: string; title?: string; kind?: string; place?: string; date?: string; hours?: string; price?: string; button?: string };
// The markup of a tasting's card in the shop's list, as captured.
const card = (c: C = {}, i = 0) => {
  const href = `/smagninger/aarhus/planted/p-${c.id ?? 901 + i}/`;
  const meta = (icon: string, text: string, more = "") =>
    `<div class="d-flex"><div class="product-event-meta__icon-wrapper"><svg class="product-event-meta__icon icon sprite-icons svg-icon icon--${icon}"></svg></div> <p class="product-event-meta__text${more}">${text}</p></div>`;
  return `<div class="col-xs-12 col-md-6"><div class="product-card-wrapper"><div class="product-card"><div class="product-card__inner product-card--event">
    <div class="image-wrapper"><a href="${href}" class="product-link"><picture></picture></a></div>
    <div class="content-wrapper"><div class="product-description"><div class="product-description__content"><div class="product-description__product-brand"> ${c.kind ?? "Smagning Aarhus"} </div>
    <a href="${href}" class="product-link"><h3 class="product-link__name"> ${c.title ?? "Planted Smagning"} </h3></a>
    <div class="description-wrapper"><p class="product-description__description"> A planted\n line. </p> <a href="${href}" class="product-description__read-more">Læs mere</a></div></div>
    <div class="product-description__meta"><div class="product-event-meta__display">${meta("map-marker-small", c.place ?? SHOP)} ${meta("calendar", c.date ?? "Friday, 10 January 2031", " product-event-meta__text--date")} ${meta("watch", c.hours ?? "Kl. 17:00 - 19:00")}</div></div></div>
    <div class="bottom-content"><div class="product-price-wrapper"><div class="product-price product-price--small"><div class="product-price__price product-price__price--small"> ${c.price ?? "499"} </div> <div class="product-price__price-text">kr.</div></div></div>
    <div class="product-basket-button__wrapper basket-button"><input type="number" value="1"> <button class="button button--basket-button">${c.button ?? "Læg i kurv"} </button></div></div></div></div></div></div></div>`;
};
const page = (cards: C[]) =>
  `<!doctype html><html><body><main><div class="grouped-category-page"><h1>Vinsmagninger i Aarhus</h1><div class="category-group"><h2>Januar</h2><div class="row">${cards.map(card).join("")}</div></div></div></main></body></html>`;
const PERIOD = { city: "aarhus", from: "2031-01-01", to: "2031-01-31" };

describe("event list", () => {
  test("reads a card into a row with one load of the city's list, saying what it is", async () => {
    const { out, calls } = await run(page([{ title: "Champagne &amp; Østers 10/1-31 i Aarhus", price: "2.499" }]), PERIOD);
    expect(calls.map((c) => c.url)).toEqual(["https://www.kjaersommerfeldt.dk/smagninger/aarhus/c-67507/"]);
    expect(calls[0]!.headers["user-agent"]).toBe("hvaskerder (+https://github.com/hoaj/hvaskerder)");
    expect(out).toMatchObject({ total: 1, complete: true, unreadable: 0 });
    const url = "https://www.kjaersommerfeldt.dk/smagninger/aarhus/planted/p-901/";
    expect(out.events).toEqual([
      {
        id: "901",
        title: "Champagne & Østers i Aarhus",
        date: "2031-01-10",
        time: "17:00",
        endTime: "19:00",
        venue: "Kjær & Sommerfeldt",
        address: "Skovvejen 2A, 8000 Aarhus C",
        area: "aarhus",
        priceDKK: 2499,
        free: false,
        priceText: "2.499 kr.",
        soldOut: null,
        cancelled: false,
        url,
        ticketUrl: url,
        description: "A planted line.",
      },
    ]);
  });

  test("Copenhagen's list when no city is named; a tasting in another city is left out", async () => {
    const { out, calls } = await run(page([{ place: "Moltkes Palæ, Dronningens Tværgade 2, 1302 København" }, { place: SHOP }]), { ...PERIOD, city: undefined });
    expect(calls.map((c) => c.url)).toEqual(["https://www.kjaersommerfeldt.dk/smagninger/koebenhavn/c-67508/"]);
    expect(out.events).toMatchObject([{ id: "901", venue: "Moltkes Palæ", address: "Dronningens Tværgade 2, 1302 København", area: "kbh" }]);
    expect(out).toMatchObject({ total: 1, complete: true });
  });

  test("the date in English or in Danish", () => {
    expect(["Friday, 08 January 2027", "lørdag, 1. maj 2027", "Saturday, 01 May 2027", "mandag, 11. oktober 2027", "Monday, 11 October 2027"].map(dateOf)).toEqual(["2027-01-08", "2027-05-01", "2027-05-01", "2027-10-11", "2027-10-11"]);
    expect(["", "Kommer snart", "31. februar 2027", "1. foo 2027"].map(dateOf)).toEqual([null, null, null, null]);
  });

  test("only its own date is taken out of a title", async () => {
    const titles = async (title: string) => (await run(page([{ title }]), PERIOD)).out.events[0].title;
    expect(await titles("De store B'er 10/1: Bourgogne &amp; Barolo")).toBe("De store B'er: Bourgogne & Barolo");
    expect(await titles("Smagning 10/12")).toBe("Smagning 10/12");
  });

  test("no row for a wine course, sold as one for several days", async () => {
    const { out } = await run(page([{ title: "WSET Level 1 Aarhus", kind: "Kursus Aarhus" }, { title: "WSET Level 2 Aarhus" }, { title: "Grundskole i vin" }]), PERIOD);
    expect(out).toMatchObject({ total: 1, complete: true, events: [{ title: "Grundskole i vin" }] });
  });

  test("sold out by its button; a cancelled one only with --include-cancelled; no hours, no price", async () => {
    const body = page([{ button: "Udsolgt" }, { title: "AFLYST: Planted" }, { hours: "", price: "" }]);
    const { out } = await run(body, PERIOD);
    expect(out.events).toMatchObject([{ id: "901", soldOut: true }, { id: "903", soldOut: null, time: null, endTime: null, priceDKK: null, priceText: null, free: null }]);
    expect((await run(body, { ...PERIOD, includeCancelled: true })).out.events.map((e: any) => [e.id, e.cancelled])).toEqual([["901", false], ["902", true], ["903", false]]);
  });

  test("only the period's, soonest first", async () => {
    const { out } = await run(page([{ date: "Saturday, 11 January 2031", hours: "Kl. 15:00 - 17:00" }, {}, { date: "Saturday, 01 February 2031" }]), PERIOD);
    expect(out.events.map((e: any) => [e.date, e.time])).toEqual([["2031-01-10", "17:00"], ["2031-01-11", "15:00"]]);
  });

  test("complete: false when the period takes in today, a card cannot be read, --limit cuts the list, or there is no card", async () => {
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
    expect((await run(page([{}]), { from: today })).out.complete).toBe(false);
    expect((await run(page([{}, { date: "Kommer snart" }]), PERIOD)).out).toMatchObject({ complete: false, unreadable: 1, total: 1 });
    expect((await run(page([{}, {}]), { ...PERIOD, limit: 1 })).out).toMatchObject({ complete: false, total: 2, events: [{ id: "901" }] });
    expect((await run(page([]), PERIOD)).out).toMatchObject({ complete: false, total: 0 });
  });

  test("a page without the list, or with cards none of which can be read, is drift", async () => {
    expect((await failure(run("<!doctype html><html><body><p>Ny side</p></body></html>", PERIOD))).kind).toBe("drift");
    expect((await failure(run(page([{ date: "" }]), PERIOD))).kind).toBe("drift");
  });

  test("--to before --from is an input failure", async () => {
    expect((await failure(run(page([]), { from: "2031-01-31", to: "2031-01-01" }))).kind).toBe("input");
  });
});
