import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import eventList from "../src/commands/event-list";
import { categoryOf, copenhagen, isIn, isTest, titleOf, toRow, type ListEvent, type Page, type Registration } from "../src/lib/races";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome, type Recorded } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => (home = tempHome()));
afterEach(() => home.cleanup());

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const html = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });

const listed = (o: Partial<ListEvent> = {}): ListEvent & Record<string, unknown> => ({
  id: 377617, eventType: 0, eventTypeName: "Running", name: "CPH URBAN NEW YEAR HALF", dateFrom: "2030-12-31", dateTo: "2030-12-31",
  location: "København", countryCode: "DK", lat: 55.68, lng: 12.57, countryName: "Denmark", region: "", hasLogo: false, isFavorite: false, distances: "21K", ...o,
});
const ld = (o: Record<string, unknown> = {}) => ({
  "@context": "https://schema.org", "@type": "Event", name: "CPH URBAN NEW YEAR HALF", startDate: "2030-12-31", endDate: "2030-12-31",
  eventStatus: "https://schema.org/EventScheduled",
  location: { "@type": "Place", address: { "@type": "PostalAddress", streetAddress: "Langeliniekaj 65", addressLocality: "København", postalCode: "2100", addressCountry: "DK" } },
  organizer: { "@type": "Organization", name: "Trailman.dk", url: "https://trailman.dk" },
  ...o,
});
const page = (ev: Record<string, unknown>) => `<!doctype html><html><head><script type="application/ld+json">${JSON.stringify(ev)}</script></head><body><h1>${ev.name}</h1></body></html>`;
const fees = [
  { DateStart: "1900-01-01", DateEnd: "2100-12-31", RegStart: "2020-01-01T00:00:00+01:00", RegEnd: "2099-01-01T00:00:00+01:00", Fee: 100, Currency: "DKK" },
  { DateStart: "1900-01-01", DateEnd: "2100-12-31", RegStart: "2099-01-01T00:00:00+01:00", RegEnd: "2099-12-30T00:00:00+01:00", Fee: 199, Currency: "DKK" },
];
const contest = (Name: string, Start: string, o: Record<string, unknown> = {}) => ({ ID: 1, Name, Start, Sex: "m/f", EntryFees: fees, SlotsLeft: -1, ...o });
const config = (contests = [contest("7 km", "2030-12-31T09:00:00+01:00"), contest("21 km", "2030-12-31T09:30:00+01:00")], forms = 1) => ({
  Registrations: Array.from({ length: forms }, () => ({ Name: "Enkelt", Contests: contests })),
  Now: "2026-12-30T12:00:00+01:00",
});

/** The site: the list, and each event's page and registration form by id. */
const siteOf = (events: ListEvent[], pages: Record<string, Response>, configs: Record<string, Response>, hasMore = false) => (r: Recorded) => {
  const path = new URL(r.url).pathname;
  if (path === "/RREvents/list") return json([{ Mode: "map", Label: "", HasMore: hasMore, Events: events }]);
  const m = /^\/(\d+)\/(registration\/config)?$/.exec(path);
  const p = m && (m[2] ? configs[m[1]!] : pages[m[1]!]);
  return p ? p.clone() : html("not found", 404);
};
const run = async (handler: (req: Recorded) => Response, args: Record<string, unknown>) => {
  const f = fakeFetch(handler);
  const c = new Client(site, makeDeps(f.fetch, home.dir).deps, { confirm: false });
  const out = (await eventList.run((eventList.args as any).parse(args), { call: (op: any, vars: any) => c.call(op, vars), session: { ids: {} }, note: () => {} } as any)) as any;
  return { out, urls: f.calls.map((r) => new URL(r.url)) };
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

describe("event list", () => {
  test("a race: its first start, each distance once, the open fee, the address and the registration page", async () => {
    const { out, urls } = await run(siteOf([listed()], { "377617": html(page(ld())) }, { "377617": json(config(undefined, 2)) }), { from: "2030-12-31" });
    expect(urls[0]!.searchParams.get("bounds")).toBe("12.42,55.58,12.77,55.75");
    expect(urls[0]!.searchParams.get("dateFrom")).toBe("2030-12-31");
    expect(urls[0]!.searchParams.get("modes")).toBe("map");
    expect(out.complete).toBe(true);
    expect(out.events).toHaveLength(1);
    const e = out.events[0];
    expect(e).toMatchObject({
      id: "377617", title: "Cph Urban New Year Half", date: "2030-12-31", time: "09:00", area: "kbh", categories: ["Løb"],
      address: "Langeliniekaj 65, 2100 København", organiser: "Trailman.dk", registrationOpen: true, priceMinDKK: 100, priceMaxDKK: 100, priceText: "100 kr.", free: false,
      url: "https://my.raceresult.com/377617/registration", ticketUrl: "https://my.raceresult.com/377617/registration",
    });
    expect(e.distances).toEqual([{ name: "7 km", time: "09:00" }, { name: "21 km", time: "09:30" }]);
    expect(e.description).toBe("Distancer: 7 km (09:00), 21 km (09:30).\nArrangør: Trailman.dk.");
  });

  test("another city: its own box, and a race outside the city's postcodes is left out", async () => {
    const events = [listed({ id: 1, location: "Aarhus" }), listed({ id: 2, location: "Silkeborg" })];
    const pages = {
      "1": html(page(ld({ location: { address: { streetAddress: "Aabrinken 1", addressLocality: "Aarhus", postalCode: "8000" } } }))),
      "2": html(page(ld({ location: { address: { addressLocality: "Silkeborg", postalCode: "8600" } } }))),
    };
    const { out, urls } = await run(siteOf(events, pages, { "1": json(config()), "2": json(config()) }), { from: "2030-12-31", city: "aarhus" });
    expect(urls[0]!.searchParams.get("bounds")).toBe("9.64,55.89,10.7,56.43");
    expect(out.events.map((e: any) => [e.id, e.area])).toEqual([["1", "aarhus"]]);
    // the race left out is not read further
    expect(urls.some((u) => u.pathname === "/2/registration/config")).toBe(false);
  });

  test("a test event and a race that began before the period are left out", async () => {
    const events = [listed({ id: 1, name: "Test event" }), listed({ id: 2, dateFrom: "2030-12-30", dateTo: "2030-12-31" }), listed({ id: 3 })];
    const { out } = await run(siteOf(events, { "3": html(page(ld())) }, { "3": json(config()) }), { from: "2030-12-31" });
    expect(out.events.map((e: any) => e.id)).toEqual(["3"]);
    expect(out.complete).toBe(true);
  });

  test("no sign-up here: no start, the event's page as the link", async () => {
    const { out } = await run(siteOf([listed()], { "377617": html(page(ld())) }, { "377617": json({ Registrations: [] }) }), { from: "2030-12-31" });
    expect(out.events[0]).toMatchObject({ time: null, url: "https://my.raceresult.com/377617/", ticketUrl: null, registrationOpen: false, free: null, description: "Distancer: 21K.\nArrangør: Trailman.dk." });
  });

  test("not complete when the list has more, when a page fails, or when there are more races than --limit", async () => {
    const one = { "377617": html(page(ld())) };
    const cfg = { "377617": json(config()) };
    expect((await run(siteOf([listed()], one, cfg, true), { from: "2030-12-31" })).out.complete).toBe(false);
    const two = [listed({ id: 1 }), listed({ id: 2 })];
    const r = await run(siteOf(two, { "1": html(page(ld())), "2": html("<html><body>gone</body></html>") }, { "1": json(config()) }), { from: "2030-12-31" });
    expect(r.out.events.map((e: any) => e.id)).toEqual(["1"]);
    expect(r.out.complete).toBe(false);
    const both = await run(siteOf(two, { "1": html(page(ld())), "2": html(page(ld())) }, { "1": json(config()), "2": json(config()) }), { from: "2030-12-31", limit: 1 });
    expect(both.out.events).toHaveLength(1);
    expect(both.out.complete).toBe(false);
  });

  test("one odd page beside a race outside the city is not Drift, only incomplete", async () => {
    const events = [listed({ id: 1, location: "Hvidovre" }), listed({ id: 2 })];
    const pages = { "1": html(page(ld({ location: { address: { addressLocality: "Hvidovre", postalCode: "2650" } } }))), "2": html("<html><body>no json-ld</body></html>") };
    const { out } = await run(siteOf(events, pages, {}), { from: "2030-12-31" });
    expect(out).toMatchObject({ events: [], complete: false });
  });

  test("every event's page changed: Drift", async () => {
    const two = [listed({ id: 1 }), listed({ id: 2 })];
    const bad = html("<html><body>no json-ld</body></html>");
    const f = await failure(run(siteOf(two, { "1": bad, "2": bad }, {}), { from: "2030-12-31" }));
    expect(f.kind).toBe("drift");
  });

  test("cancelled races only with --include-cancelled", async () => {
    const h = () => siteOf([listed()], { "377617": html(page(ld({ eventStatus: "https://schema.org/EventCancelled" }))) }, { "377617": json(config()) });
    expect((await run(h(), { from: "2030-12-31" })).out.events).toHaveLength(0);
    expect((await run(h(), { from: "2030-12-31", includeCancelled: true })).out.events[0].cancelled).toBe(true);
  });

  test("--to before --from is an input failure", async () => {
    expect((await failure(run(siteOf([], {}, {}), { from: "2030-12-31", to: "2030-12-30" }))).kind).toBe("input");
  });
});

describe("races", () => {
  test("copenhagen: a start in the event's zone as Copenhagen's day and clock; the form's empty start is none", () => {
    expect(copenhagen("2026-12-31T09:00:00+01:00")).toEqual({ date: "2026-12-31", time: "09:00" });
    expect(copenhagen("2027-06-01T07:30:00Z")).toEqual({ date: "2027-06-01", time: "09:30" });
    expect(copenhagen("0001-01-01T00:00:00Z")).toBeNull();
    expect(copenhagen(null)).toBeNull();
  });

  test("isIn: the postcode decides, else the town", () => {
    expect(isIn("kbh", "1152", ["København"])).toBe(true);
    expect(isIn("kbh", "2650", ["Hvidovre"])).toBe(false);
    expect(isIn("kbh", "", ["København Ø"])).toBe(true);
    expect(isIn("kbh", null, ["Helsingør"])).toBe(false);
  });

  test("titleOf: only a name all in capitals changes", () => {
    expect(titleOf("CPH URBAN NEW YEAR HALF")).toBe("Cph Urban New Year Half");
    expect(titleOf("DM27 IS-SVØMNING (WORLD CUP)")).toBe("Dm27 Is-Svømning (World Cup)");
    expect(titleOf("LNBK Damhussøen Februarløb 2027")).toBe("LNBK Damhussøen Februarløb 2027");
  });

  test("isTest and categoryOf", () => {
    expect(isTest("Test - Medlemsweekend DARU + Mini race")).toBe(true);
    expect(isTest("SideRun 2027 Test løb 1")).toBe(false);
    expect(categoryOf("Trail Running")).toEqual(["Løb"]);
    expect(categoryOf("Other")).toEqual([]);
    expect(categoryOf("Equestrian")).toEqual(["Equestrian"]);
  });

  test("toRow: a sign-up window with the form's empty end, or no currency, is open", () => {
    const fee = (o: Record<string, unknown>) => ({ Registrations: [{ Contests: [{ Name: "5K", Start: "2030-03-18T17:30:00+01:00", EntryFees: [{ RegStart: "2020-01-01T00:00:00Z", RegEnd: "0001-01-01T00:00:00Z", Fee: 150, Currency: "DKK", ...o }] }] }] }) as Registration;
    const at = Date.parse("2030-01-01T00:00:00Z");
    expect(toRow(listed({ dateFrom: "2030-03-18" }), ld() as Page, fee({}), "kbh", at)).toMatchObject({ registrationOpen: true, priceMinDKK: 150 });
    expect(toRow(listed({ dateFrom: "2030-03-18" }), ld() as Page, fee({ RegEnd: "2031-01-01T00:00:00Z", Currency: "" }), "kbh", at)).toMatchObject({ registrationOpen: true, priceMinDKK: 150 });
    expect(toRow(listed({ dateFrom: "2030-03-18" }), ld() as Page, fee({ RegStart: "0001-01-01T00:00:00Z", RegEnd: "2029-01-01T00:00:00Z" }), "kbh", at)).toMatchObject({ registrationOpen: false, priceMinDKK: null });
  });

  test("toRow: the open fee only, and sold out when every contest is", () => {
    const reg: Registration = { Registrations: [{ Contests: [{ Name: "5K", Start: "2030-03-18T17:30:00+01:00", EntryFees: [{ RegStart: "2020-01-01T00:00:00Z", RegEnd: "2031-01-01T00:00:00Z", Fee: 87.5, Currency: "DKK" }], SlotsLeft: 0 }] }] };
    const r = toRow(listed({ dateFrom: "2030-03-18" }), ld() as Page, reg, "kbh", Date.parse("2030-01-01T00:00:00Z"));
    expect(r).toMatchObject({ time: "17:30", priceMinDKK: 87.5, priceMaxDKK: 87.5, priceText: "87,50 kr.", registrationOpen: true, soldOut: true, free: false });
  });
});
