import { afterEach, beforeEach, expect, test } from "bun:test";
import eventList from "../src/commands/event-list";
import { Client } from "../src/runtime/call";
import site from "../src/site";
import { failure, fakeFetch, html, json, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => {
  home = tempHome();
});
afterEach(() => home.cleanup());

type Event = { id: number; name?: string; at: string; collection?: string; url?: string; description?: string | null; requestFreeTourUrl?: string };
const event = ({ at, ...e }: Event) => ({ name: "Planted tour", description: "<p>Omvisning i <b>samlingen</b></p>", collection: "Gratis Omvisninger", url: "/gratis-omvisninger/planted", eventType: "FreeTourPage", dateTime: `${at}Z`, formattedDateTime: at, ...e });
const CONTACT = { companyName: "Davids Samling", streetName: "Kronprinsessegade", streetNumber: "30-32", additionalStreetInfo: null, zipPostalCode: "1306", city: "København K" };

/** `value` as Nuxt writes a page's data: one flat list, whose objects and lists hold places in it. */
function flat(value: unknown): unknown[] {
  const list: unknown[] = [];
  const put = (v: unknown): number => {
    if (v === undefined) return -1;
    const at = list.push(null) - 1;
    list[at] = v === null || typeof v !== "object" ? v : Array.isArray(v) ? v.map(put) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, put(x)]));
    return at;
  };
  // the page's data and its answers are wrapped, as in ["ShallowReactive", 1]
  list.push(["ShallowReactive", 1]);
  put(value);
  return list;
}
const page = (days: unknown, contact: object = CONTACT) => {
  const data = flat({ data: { "page:/kalender:da-dk": { title: "Kalender" }, $planted: days }, state: { footer: contact } });
  return `<!doctype html><html><body><script type="application/json" id="__NUXT_DATA__">${JSON.stringify(data)}</script></body></html>`;
};
const byDay = (events: Event[]) => Object.fromEntries([...new Set(events.map((e) => e.at.slice(0, 10)))].map((d) => [`${d}T00:00:00`, { calendarEvents: events.filter((e) => e.at.startsWith(d)).map(event) }]));
type Time = { id: string; at: string; end?: string; left?: number; price?: number };
/** The booking system's answer, a day at a time. */
const upcoming = (times: Time[]) => ({ items: times.map((t) => ({ date: t.at.slice(0, 10), times: [{ id: t.id, name: "Planted", time: t.at.slice(11), endTime: t.end, availableSeats: { total: t.left ?? 5 }, totalSeats: { total: 15 }, displayPrice: t.price ?? 0 }] })) });
/** The museum's calendar page, and its times in the booking system, on another host. */
const run = async (body: string, args: Record<string, unknown>, bookings: Response | Time[] = []) => {
  const f = fakeFetch(({ url }) => (new URL(url).pathname === "/kalender" ? html(body) : bookings instanceof Response ? bookings.clone() : json(upcoming(bookings))));
  const c = new Client(site, makeDeps(f.fetch, home.dir).deps, { confirm: false });
  const out = (await eventList.run((eventList.args as any).parse(args), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} })) as any;
  return { out, calls: f.calls };
};
const PERIOD = { from: "2030-01-01", to: "2030-01-31" };

test("a free tour, a row per start, with the museum's address from the page, in two requests that say what it is", async () => {
  const { out, calls } = await run(page(byDay([{ id: 7, at: "2030-01-05T13:00:00", requestFreeTourUrl: "https://tickets.example/7" }, { id: 7, at: "2030-01-05T14:00:00" }])), PERIOD);
  expect(calls.map((c) => c.url)).toEqual(["https://www.davidmus.dk/kalender", "https://bfui7akuui.execute-api.eu-west-1.amazonaws.com/companies/c4149a85003a4785884a2b8afa665b60/upcoming?language=da&filterLanguages=&from=2030-01-01&to=2030-02-01"]);
  for (const c of calls) expect(c.headers["user-agent"]).toStartWith("hvaskerder ");
  expect(out).toMatchObject({ total: 2, complete: true, unreadable: 0 });
  expect(out.events.map((e: any) => e.id)).toEqual(["7-2030-01-05-1300", "7-2030-01-05-1400"]);
  expect(out.events[0]).toEqual({
    id: "7-2030-01-05-1300", title: "Planted tour", type: "Gratis Omvisninger", date: "2030-01-05", time: "13:00", endTime: null, venue: "Davids Samling", address: "Kronprinsessegade 30-32, 1306 København K", area: "kbh",
    priceDKK: 0, free: true, priceText: "Gratis", soldOut: null, cancelled: false, url: "https://www.davidmus.dk/gratis-omvisninger/planted", ticketUrl: "https://tickets.example/7", description: "Omvisning i samlingen",
  });
});

test("a talk's hour is Copenhagen's own, though another field has it with a Z, and it has no price: the page states none", async () => {
  const { out } = await run(page(byDay([{ id: 8, at: "2030-06-05T17:00:00", collection: "Davids Bazar", url: "/davids-bazar/planted", description: null }])), { from: "2030-06-05" });
  expect(out.events).toMatchObject([{ time: "17:00", type: "Davids Bazar", priceDKK: null, free: null, priceText: null, ticketUrl: null, description: null }]);
});

test("the booking system says when a tour ends, whether it is full and what a talk costs", async () => {
  const link = (id: string) => ({ requestFreeTourUrl: `https://davidmus.example/experience/${id}` });
  const events = [{ id: 1, at: "2030-01-05T13:00:00", ...link("aa-1") }, { id: 1, at: "2030-01-05T14:00:00", ...link("aa-1") }, { id: 2, at: "2030-01-06T13:00:00", ...link("bb") }, { id: 3, at: "2030-01-09T17:00:00", collection: "Davids Bazar" }, { id: 4, at: "2030-01-10T17:00:00", collection: "Davids Bazar" }];
  const times = [{ id: "aa-1", at: "2030-01-05T13:00", end: "14:00", left: 0 }, { id: "aa-1", at: "2030-01-05T14:00", end: "15:00", left: 3 }, { id: "other", at: "2030-01-06T13:00", end: "14:00", left: 0 }, { id: "cc", at: "2030-01-09T17:00", end: "18:00", price: 50 }];
  const { out } = await run(page(byDay(events)), PERIOD, times);
  expect(out.events.map((e: any) => [e.time, e.endTime, e.soldOut, e.priceText, e.free])).toEqual([["13:00", "14:00", true, "Gratis", true], ["14:00", "15:00", null, "Gratis", true], ["13:00", null, null, "Gratis", true], ["17:00", "18:00", null, "Fra 50 kr.", null], ["17:00", null, null, null, null]]);
});

test("the rows stand when the booking system does not answer; with no event in the period it is not asked", async () => {
  const events = [{ id: 1, at: "2030-01-05T13:00:00" }];
  for (const bad of [json({ message: "Forbidden" }, 403), json({ items: [{ day: "2030-01-05" }] }), html("Service Unavailable", 503)]) expect((await run(page(byDay(events)), PERIOD, bad)).out).toMatchObject({ total: 1, complete: true, events: [{ time: "13:00", endTime: null, soldOut: null }] });
  expect((await run(page(byDay(events)), { from: "2030-03-01" })).calls).toHaveLength(1);
});

test("sold out, cancelled, a word searched for, soonest first and the limit", async () => {
  const events = [{ id: 1, at: "2030-01-20T18:00:00", name: "UDSOLGT: Sen" }, { id: 2, at: "2030-01-10T18:00:00", name: "Aflyst: Planted" }, { id: 3, at: "2030-01-05T18:00:00", name: "Keramik" }, { id: 4, at: "2030-02-05T18:00:00" }];
  const rows = async (a: object) => (await run(page(byDay(events)), { ...PERIOD, ...a })).out;
  expect((await rows({})).events.map((e: any) => [e.title, e.soldOut])).toEqual([["Keramik", null], ["UDSOLGT: Sen", true]]);
  expect((await rows({ includeCancelled: true })).events.map((e: any) => e.cancelled)).toEqual([false, true, false]);
  expect((await rows({ query: "KERAMIK samlingen" })).events).toHaveLength(1);
  expect(await rows({ limit: 1 })).toMatchObject({ total: 2, complete: false, events: [{ title: "Keramik" }] });
});

test("not complete: a date that cannot be read, and an empty calendar", async () => {
  const bad = { "2030-01-05T00:00:00": { calendarEvents: [event({ id: 1, at: "2030-01-05T13:00:00" }), event({ id: 2, at: "snart" })] } };
  expect((await run(page(bad), PERIOD)).out).toMatchObject({ total: 1, unreadable: 1, complete: false });
  expect((await run(page({}), PERIOD)).out).toMatchObject({ events: [], complete: false });
});

test("Drift: no calendar in the page's data, another shape of it, no address, no data at all", async () => {
  for (const body of [page(undefined), page([]), page({ "2030-01-05T00:00:00": { events: [] } }), page({}, { companyName: "Davids Samling" }), "<!doctype html><html><body></body></html>"]) expect((await failure(run(body, PERIOD))).kind).toBe("drift");
});

// Understory answers nothing when `from` and `to` are both today, so a full tour went unmarked on the day itself (#591)
test("asks the booking system to the day after the last date", async () => {
  const { calls } = await run(page(byDay([{ id: 1, at: "2030-01-05T13:00:00" }])), { from: "2030-01-05" });
  expect(new URL(calls[1]!.url).searchParams.get("to")).toBe("2030-01-06");
});
