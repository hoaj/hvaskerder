import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import eventList from "../src/commands/event-list";
import { priceOf, startsOf, timing } from "../src/lib/events";
import { Client } from "../src/runtime/call";
import site from "../src/site";
import { failure, fakeFetch, html, json, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => {
  home = tempHome();
  timing.pauseMs = 0;
});
afterEach(() => home.cleanup());

type Listed = { slug: string; name?: string; first: string; last?: string; location?: string; castle?: string; type?: string; description?: string; soldOut?: boolean };
const listed = (e: Listed) => ({
  name: e.name ?? "Planted event", startDate: `${e.first}T00:00:00`, endDate: `${e.last ?? e.first}T00:00:00`, location: e.location ?? "Christiansborg Slot", description: e.description ?? "", imageUrl: "/media/x.jpg",
  type: e.type ?? "Kammeret", url: `/${e.castle ?? "christiansborg-slot"}/kalender/${e.slug}/`, isSoldOut: e.soldOut ?? false,
});
const page = (facts: Record<string, string>, o: { street?: string; postcode?: string; ticket?: boolean } = {}) =>
  `<!doctype html><html><body><main><h1>Another title</h1><p class="text-h4 text-center"> The lead of the page. </p><div class="flex">${Object.entries(facts)
    .map(([k, v]) => `<div> <div class="font-bold">${k}</div> <div>${v}</div> </div>`)
    .join("")}</div>${o.ticket === false ? "" : '<a href="/loby/event/11aa" class="btn btn--border" aria-label="KØB BILLET"></a>'}</main><footer><div itemprop="address"><span itemprop="streetAddress"> ${o.street ?? "Christiansborg Slot - Prins Jørgens Gård 5"} </span><span itemprop="postalCode"> ${o.postcode ?? "1218"} </span><span itemprop="addressLocality"> København K </span></div></footer></body></html>`;
/** The site: its calendar, and a page for each event by its slug. */
const run = async (events: Listed[], pages: Record<string, string>, args: Record<string, unknown>) => {
  const f = fakeFetch(({ url }) => {
    const { pathname } = new URL(url);
    if (pathname === "/api/events") return json(events.map(listed));
    return html(pages[pathname.split("/")[3]!] ?? "<!doctype html><html><body></body></html>");
  });
  const c = new Client(site, makeDeps(f.fetch, home.dir).deps, { confirm: false });
  const out = (await eventList.run((eventList.args as any).parse(args), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} })) as any;
  return { out, calls: f.calls };
};
const PERIOD = { from: "2030-01-01", to: "2030-01-31" };

describe("startsOf", () => {
  const span = { first: "2030-01-05", last: "2030-03-31" };
  const days = (words: string, s = span) => {
    const got = startsOf(words, s);
    return Array.isArray(got) ? got.map((x) => [x.date, x.time, x.endTime].filter(Boolean).join(" ")) : got;
  };
  test("the days a page names, each with all its hours", () => {
    expect(days("6. og 7. januar kl. 10.00, 12.00 og 14.00")).toEqual(["2030-01-06 10:00", "2030-01-06 12:00", "2030-01-06 14:00", "2030-01-07 10:00", "2030-01-07 12:00", "2030-01-07 14:00"]);
    expect(days("22., 26. og 27. januar kl. 11 og 13")).toEqual(["2030-01-22 11:00", "2030-01-22 13:00", "2030-01-26 11:00", "2030-01-26 13:00", "2030-01-27 11:00", "2030-01-27 13:00"]);
    expect(days("11., 18. januar og 9. marts kl. 13.00-15.30 (Dørene åbner kl. 12.30)")).toEqual(["2030-01-11 13:00 15:30", "2030-01-18 13:00 15:30", "2030-03-09 13:00 15:30"]);
    expect(days("20. januar, 18. februar, 15. marts, kl. 18.00-18.45 og 19.30-20.15")).toHaveLength(6);
    expect(days("13.-15. februar kl. 10.00-17.00")).toEqual(["2030-02-13 10:00 17:00", "2030-02-14 10:00 17:00", "2030-02-15 10:00 17:00"]);
  });
  test("one day: with a weekday, with doors that open before it, with no kl., with hours in words", () => {
    const once = { first: "2030-01-28", last: "2030-01-28" };
    expect(days("Mandag 28. januar kl. 17.00-18.00", once)).toEqual(["2030-01-28 17:00 18:00"]);
    expect(days("28. januar 17.30-19.30 | Dørene åbner 17.00", once)).toEqual(["2030-01-28 17:30 19:30"]);
    expect(days("28. januar | 11.00-19.00", once)).toEqual(["2030-01-28 11:00 19:00"]);
    expect(days("Mandag kl. 17-18", once)).toEqual(["2030-01-28 17:00 18:00"]);
    expect(days("28. januar ved solnedgang", once)).toEqual(["2030-01-28"]);
    expect(days("", once)).toEqual(["2030-01-28"]);
    // another day than the calendar's
    expect(days("29. januar kl. 17", once)).toBeNull();
  });
  test("weekdays, of the months the page names and inside the calendar's days", () => {
    expect(days("Lørdage og søndag i januar, februar marts og april | Kl. 10.45 og 13.00.", { first: "2030-01-05", last: "2030-01-13" })).toEqual(
      ["2030-01-05", "2030-01-06", "2030-01-12", "2030-01-13"].flatMap((d) => [`${d} 10:45`, `${d} 13:00`]),
    );
    expect(days("Søndage i marts kl. 14")).toEqual(["2030-03-03 14:00", "2030-03-10 14:00", "2030-03-17 14:00", "2030-03-24 14:00", "2030-03-31 14:00"]);
    expect(days("Hver torsdag kl. 18", { first: "2030-01-05", last: "2030-01-17" })).toEqual(["2030-01-10 18:00", "2030-01-17 18:00"]);
    expect(days("Alle dage kl. 11.00", { first: "2030-01-05", last: "2030-01-06" })).toEqual(["2030-01-05 11:00", "2030-01-06 11:00"]);
  });
  test("selected days: only the first is known, and it must be on the weekday the page names", () => {
    expect(days("Udvalgte dage hen over hele året")).toEqual(["2030-01-05"]);
    expect(days("Udvalgte dage hen over hele året | 17.00-18.30")).toEqual(["2030-01-05 17:00 18:30"]);
    expect(days("Udvalgte lørdage januar-marts | 18.00 - 20.00 | Døre: 17.30")).toEqual(["2030-01-05 18:00 20:00"]);
    expect(days("Udvalgte torsdage januar-marts | 18.00 - 20.00")).toBeNull();
  });
  test("weekdays before the numbers: the number of a day is never an hour", () => {
    const two = ["2030-01-19 11:00", "2030-01-20 11:00"];
    for (const words of ["Lørdag 19. og søndag 20. januar kl. 11", "Lørdag den 19. og søndag den 20. januar kl. 11.00", "Lørdag d. 19. januar og søndag d. 20. januar | Kl. 11"]) expect(days(words)).toEqual(two);
  });
  test("hours that are not all days', and days that are left out, are not read", () => {
    for (const words of ["19. januar kl. 11 og 20. januar kl. 13", "19. januar kl. 11.00-12.00 | 20. januar kl. 13.00-14.00", "Hver lørdag kl. 11 og søndag kl. 13", "Alle dage kl. 11.00 og lørdag kl. 13.00", "Lørdage kl. 11 (ikke 19. januar)", "Lørdage i januar undtagen 19. januar kl. 11"]) expect(days(words)).toBeNull();
  });
  test("selected days that the page names after all; an hour with fra and til, and one that ends at midnight", () => {
    expect(days("Udvalgte dage: 5. januar, 13. februar og 6. marts kl. 17")).toEqual(["2030-01-05 17:00", "2030-02-13 17:00", "2030-03-06 17:00"]);
    const once = { first: "2030-01-28", last: "2030-01-28" };
    expect(days("Mandag den 28. januar fra kl. 17.00 til 18.30", once)).toEqual(["2030-01-28 17:00 18:30"]);
    expect(days("28. januar kl. 20.00-24.00", once)).toEqual(["2030-01-28 20:00 00:00"]);
  });
  test("a span never stands for its days", () => {
    expect(days("")).toBe("undated");
    expect(days("Se alle datoer i billetsalget")).toBe("undated");
    for (const words of ["Søndag kl. 13", "Løbende", "28. januar - 3. februar kl. 11", "1. april kl. 11", "31. februar", "Torsdage januar-marts kl. 18", "6. januar kl. 25.00"]) expect(days(words)).toBeNull();
  });
  test("over New Year each day gets its own year", () => {
    expect(days("30. december og 2. januar kl. 11", { first: "2029-12-30", last: "2030-01-02" })).toEqual(["2029-12-30 11:00", "2030-01-02 11:00"]);
  });
});

test("priceOf: the price for everyone, and words where the entrance comes on top", () => {
  expect(priceOf("250 kr. | KLUB: 200 kr. | Gratis for børn under 4 år")).toEqual({ priceDKK: 250, free: null, priceText: "250 kr., KLUB: 200 kr., Gratis for børn under 4 år" });
  expect(priceOf("495 kr. (inkl. materialer) | 396 kr. for KLUB").priceDKK).toBe(495);
  for (const words of ["30 kr. + entré", "Alm. entrébillet", "Alm. Entré | Gratis", "30 kr. pr. æg + entré", "Gratis adgang for børn | Alm. entré for voksne"]) expect(priceOf(words)).toMatchObject({ priceDKK: null, free: null });
  expect(priceOf("Gratis")).toEqual({ priceDKK: 0, free: true, priceText: "Gratis" });
  expect(priceOf(null)).toEqual({ priceDKK: null, free: null, priceText: null });
});

describe("event list", () => {
  test("a row per start, with the page's price, room and address, saying what it is", async () => {
    const { out, calls } = await run(
      [{ slug: "tour", name: "Planted tour ", first: "2030-01-06", last: "2030-01-07", type: "Særrundvisning", description: "Two lines  of text." }],
      { tour: page({ Lokation: "Riddersalen | Christiansborg Slot", Dato: "6. og 7. januar kl. 10.00-11.00", Pris: "250 kr. | KLUB: 200 kr.", Sprog: "Dansk" }) },
      PERIOD,
    );
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual(["/api/events", "/christiansborg-slot/kalender/tour/"]);
    for (const c of calls) expect(c.headers["user-agent"]).toStartWith("hvaskerder ");
    expect(out).toMatchObject({ total: 2, complete: true, unreadable: 0, undated: [] });
    expect(out.events[1].id).toBe("tour-2030-01-07-1000");
    expect(out.events[0]).toEqual({
      id: "tour-2030-01-06-1000", title: "Planted tour", type: "Særrundvisning", date: "2030-01-06", time: "10:00", endTime: "11:00", venue: "Christiansborg Slot", address: "Prins Jørgens Gård 5, 1218 København K", area: "kbh",
      priceDKK: 250, free: null, priceText: "250 kr., KLUB: 200 kr.", soldOut: null, cancelled: false, url: "https://denkongeligesamling.dk/christiansborg-slot/kalender/tour/", ticketUrl: "https://denkongeligesamling.dk/loby/event/11aa",
      description: "Two lines of text.\nLokation: Riddersalen, Christiansborg Slot\nSprog: Dansk",
    });
  });

  test("left out with no page asked for: exhibitions, daily tours, the club's own, other towns, other days", async () => {
    const { out, calls } = await run(
      [
        { slug: "a", first: "2030-01-05", last: "2030-06-01", type: "Udstilling" },
        { slug: "b", first: "2030-01-05", last: "2045-03-31", name: "Daglig rundvisning: Planted" },
        { slug: "c", first: "2030-01-05", type: "KLUB" },
        { slug: "d", first: "2030-01-05", location: "Koldinghus", castle: "koldinghus" },
        { slug: "e", first: "2030-02-05" },
      ],
      {},
      PERIOD,
    );
    expect(calls).toHaveLength(1);
    expect(out).toMatchObject({ events: [], complete: true, unreadable: 0 });
  });

  test("left out by its page: for members, or outside the city; a teaser from the page when the calendar has none", async () => {
    const dato = { Lokation: "Salen", Dato: "5. januar kl. 9" };
    const { out } = await run(
      ["a", "b", "c", "d"].map((slug) => ({ slug, first: "2030-01-05" })),
      { a: page({ ...dato, Pris: "Gratis for medlemmer af KLUB" }), b: page({ ...dato, Adgang: "Kun for medlemmer" }), c: page(dato, { street: "Planted Slot 1", postcode: "3480" }), d: page(dato, { ticket: false, street: "Rosenborg Slot - Øster Voldgade 4A", postcode: "1350" }) },
      PERIOD,
    );
    expect(out.events).toMatchObject([{ id: "d-2030-01-05-0900", time: "09:00", address: "Øster Voldgade 4A, 1350 København K", ticketUrl: null, priceText: null, description: "The lead of the page.\nLokation: Salen" }]);
    expect(out).toMatchObject({ complete: true, unreadable: 0 });
  });

  test("what is held every day for months is the ordinary visit, whatever it is called; in a holiday week it is an event", async () => {
    const { out } = await run([{ slug: "visit", first: "2029-01-14", last: "2045-03-31", type: "Rundvisning" }, { slug: "week", first: "2030-01-30", last: "2030-02-05" }], { visit: page({ Dato: "Alle dage kl. 13.00" }), week: page({ Dato: "Alle dage kl. 11.00" }) }, PERIOD);
    expect(out.events.map((e: any) => e.id)).toEqual(["week-2030-01-30-1100", "week-2030-01-31-1100"]);
    expect(out).toMatchObject({ complete: true, unreadable: 0 });
  });

  test("a series whose days only the ticket office has is named, not shown", async () => {
    const { out } = await run([{ slug: "x", name: "Planted series", first: "2029-12-16", last: "2030-01-30" }], { x: page({ Dato: "Se alle datoer i billetsalget" }) }, PERIOD);
    expect(out).toMatchObject({ events: [], complete: true, unreadable: 0, undated: [{ title: "Planted series", from: "2029-12-16", to: "2030-01-30", url: "https://denkongeligesamling.dk/christiansborg-slot/kalender/x/" }] });
  });

  test("sold out, cancelled, a word searched for, soonest first and the limit", async () => {
    const events = [{ slug: "late", first: "2030-01-20", soldOut: true }, { slug: "off", name: "AFLYST: Planted", first: "2030-01-10" }, { slug: "soon", name: "Et værksted", first: "2030-01-05" }];
    const pages = { late: page({ Dato: "20. januar kl. 17" }), off: page({ Dato: "10. januar kl. 17" }), soon: page({ Dato: "5. januar kl. 17" }) };
    const rows = async (a: object) => (await run(events, pages, { ...PERIOD, ...a })).out;
    expect((await rows({})).events.map((e: any) => [e.id, e.soldOut, e.cancelled])).toEqual([["soon-2030-01-05-1700", null, false], ["late-2030-01-20-1700", true, false]]);
    expect((await rows({ includeCancelled: true })).events.map((e: any) => e.cancelled)).toEqual([false, true, false]);
    // cancelled on its page only
    const off = async (a: object) => (await run([{ slug: "x", first: "2030-01-10" }], { x: page({ Dato: "10. januar kl. 17 – AFLYST" }) }, { ...PERIOD, ...a })).out;
    expect((await off({})).events).toEqual([]);
    expect((await off({ includeCancelled: true })).events).toMatchObject([{ cancelled: true }]);
    expect((await rows({ query: "vaerksted" })).events).toHaveLength(0);
    expect((await rows({ query: "VÆRKSTED" })).events).toHaveLength(1);
    expect(await rows({ limit: 1 })).toMatchObject({ total: 2, complete: false, events: [{ id: "soon-2030-01-05-1700" }] });
  });

  test("not complete: days that cannot be read, an odd page, an empty calendar; Drift when no page can be read", async () => {
    const ok = { slug: "ok", first: "2030-01-05" };
    const pages = { ok: page({ Dato: "5. januar kl. 17" }), odd: page({ Dato: "Løbende" }) };
    expect((await run([ok, { slug: "odd", first: "2030-01-05", last: "2030-01-09" }], pages, PERIOD)).out).toMatchObject({ total: 1, unreadable: 1, complete: false });
    expect((await run([ok, { slug: "gone", first: "2030-01-05" }], pages, PERIOD)).out).toMatchObject({ total: 1, unreadable: 1, complete: false });
    expect((await run([], pages, PERIOD)).out.complete).toBe(false);
    expect((await failure(run([{ slug: "gone", first: "2030-01-05" }], pages, PERIOD))).kind).toBe("drift");
  });
});
