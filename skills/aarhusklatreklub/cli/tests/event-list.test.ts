import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { daysOff, isExcepted, isOff, momentOf } from "../src/lib/events";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => (home = tempHome()));
afterEach(() => home.cleanup());

type E = Record<string, unknown>;
// An entry as the calendar gives it. 10 January 2031 is a Friday.
const entry = (over: E = {}) => ({
  id: 647, title: "ÅBEN FREDAG", start: "2031-01-10T16:00", end: "2031-01-10T19:00", description: "", color: "#0080ff", calendarEventTimeID: 17913, location: "Aarhus Klatreklub", linkEvent: "",
  address: "Karen Blixens boulevard 27e", clubName: "AARHUS KLATREKLUB", startDate: "10.01.2031", startHour: "16.00", allDay: false, isClosingDay: false, ...over,
});
const LINES = [
  "Vil du prøve? Vi hjælper dig!", "<strong>Kig forbi hver fredag kl. 16:00-19:00</strong> (undtagelser, herunder juli og juleferien, annonceres her på hjemmesiden) på Vej 1.",
  "Det koster 95 kr. for alle aldre, inklusive lån af sko. Børn skal ledsages af en voksen.",
];
/** The front page as Squarespace draws it. */
const front = (lines = LINES, heading = "ÅBEN FREDAG") => `<!doctype html><html><body><main>
<div class="sqs-html-content"><h1>FÆLLESSKAB</h1><p>24 timer i døgnet</p></div>
<div class="sqs-html-content"><h2>${heading}</h2>${lines.map((l) => `<p class="">${l} </p>`).join("")}</div></main></body></html>`;

const run = async (entries: unknown, args: E, page: string | number = front()) => {
  const f = fakeFetch((c: { url: string }) => {
    if (c.url.includes("calendarj.aspx")) return Response.json(entries);
    return new Response(typeof page === "number" ? "" : page, { status: typeof page === "number" ? page : 200, headers: { "content-type": "text/html;charset=utf-8" } });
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
const PERIOD = { from: "2031-01-06", to: "2031-01-19" };

describe("event list", () => {
  test("an open Friday, its price and who may come from the club's front page", async () => {
    const { out, calls } = await run([entry()], PERIOD);
    expect(calls.map((c) => c.url)).toEqual(["https://aarhusklatreklub.klub-modul.dk/cms/include/api/calendarj.aspx?start=2031-01-06&end=2031-01-19&tag=", "https://www.aarhusklatreklub.dk/"]);
    for (const c of calls) expect(c.headers["user-agent"]).toStartWith("hvaskerder ");
    expect(out).toMatchObject({ complete: true, unreadable: 0 });
    expect(out.events).toEqual([
      {
        id: "17913", title: "Åben fredag: klatring og bouldering", date: "2031-01-10", time: "16:00", endTime: "19:00", venue: "Aarhus Klatreklub", address: "Karen Blixens Boulevard 27E, 8220 Brabrand",
        area: "aarhus", priceDKK: 95, free: false, priceText: "Det koster 95 kr. for alle aldre, inklusive lån af sko.", soldOut: null, cancelled: false, url: "https://www.aarhusklatreklub.dk/", ticketUrl: null,
        description: expect.stringContaining("Børn skal ledsages af en voksen."),
      },
    ]);
  });

  test("the club's own things are left out, and without an open Friday the front page is not asked for", async () => {
    const own = ["KLUBVÆRT - TRÆFFETID", "INTROAFTEN I AARHUS KLATREKLUB D. 28/1", "Yoga den 27. december", "Talentholdet", "Skoleklatring - Holme Skole", "Rutebyg før åben fredag", "ÅBEN FREDAG - AFLYST"].map((title, i) => entry({ title, calendarEventTimeID: i }));
    const { out, calls } = await run(own, PERIOD);
    expect(calls).toHaveLength(1);
    expect(out).toMatchObject({ events: [], complete: true, unreadable: 0 });
    expect((await run([], PERIOD)).out).toMatchObject({ events: [], complete: true });
  });

  test("off in July and the Christmas holiday, as the page says, and on a closing day of the calendar", async () => {
    const on = (day: string, over: E = {}) => entry({ start: `${day}T16:00`, end: `${day}T19:00`, ...over });
    const days = ["2031-06-27", "2031-07-04", "2031-08-01", "2031-12-19", "2031-12-26", "2032-01-02", "2032-01-09"].map((d) => on(d));
    const dates = async (lines?: string[], more: unknown[] = []) => (await run([...days, ...more], { from: "2031-06-01", to: "2032-01-31" }, front(lines))).out.events.map((e: any) => e.date);
    expect(await dates()).toEqual(["2031-06-27", "2031-08-01", "2031-12-19", "2032-01-09"]);
    expect(await dates(undefined, [on("2031-08-01", { title: "LUKKET", isClosingDay: true, allDay: true })])).toEqual(["2031-06-27", "2031-12-19", "2032-01-09"]);
    // closed for some days, the last one to midnight
    expect(await dates(undefined, [on("2031-08-01", { title: "LUKKET", start: "2031-07-28T00:00", end: "2031-08-02T00:00", isClosingDay: true, allDay: true })])).toEqual(["2031-06-27", "2031-12-19", "2032-01-09"]);
    // a page that excepts nothing leaves it to the calendar
    expect(await dates(["Kig forbi hver fredag."])).toHaveLength(7);
  });

  test("off on the days the front page announces, in the part about the open Friday or another", async () => {
    const days = ["2031-01-10", "2031-01-17", "2031-01-24", "2031-01-31"].map((d, i) => entry({ start: `${d}T16:00`, end: `${d}T19:00`, calendarEventTimeID: i }));
    const dates = async (page: string) => (await run(days, { from: "2031-01-06", to: "2031-01-31" }, page)).out.events.map((e: any) => e.date.slice(5));
    expect(await dates(front())).toEqual(["01-10", "01-17", "01-24", "01-31"]);
    expect(await dates(front([...LINES, "OBS: Der er ingen åben fredag den 17. januar."]))).toEqual(["01-10", "01-24", "01-31"]);
    expect(await dates(front().replace("24 timer i døgnet", "Åben fredag er aflyst 10/1 og 24/1. Vi ses den 31. januar!"))).toEqual(["01-17", "01-31"]);
    expect(await dates(front([...LINES, "Vi holder lukket fra 13. til 24. januar."]))).toEqual(["01-10", "01-31"]);
  });

  test("no price the page does not state", async () => {
    expect((await run([entry()], PERIOD, front(["Kig forbi hver fredag."]))).out.events).toMatchObject([{ priceDKK: null, priceText: null, free: null }]);
  });

  test("not complete: a start that cannot be read, the limit, and a period that has begun; today's stay", async () => {
    expect((await run([entry({ start: "snart" }), entry()], PERIOD)).out).toMatchObject({ events: [{ date: "2031-01-10" }], unreadable: 1, complete: false });
    expect((await run([entry(), entry({ calendarEventTimeID: 2, start: "2031-01-17T16:00", end: "2031-01-17T19:00" })], { ...PERIOD, limit: 1 })).out).toMatchObject({ events: [{ date: "2031-01-10" }], complete: false });
    expect((await run([], { from: "2020-01-03" })).out).toMatchObject({ complete: false });
    expect((await run([], {})).out).toMatchObject({ complete: true });
  });

  test("Drift: a front page that no longer tells of the open Friday, and a calendar of another shape", async () => {
    for (const page of [front(LINES, "HOLDTRÆNING"), front([]), "<!doctype html><html><body><p>x</p></body></html>", 404]) expect((await failure(run([entry()], PERIOD, page))).kind).toBe("drift");
    for (const bad of [{ events: [] }, [{ title: "ÅBEN FREDAG" }]]) expect((await failure(run(bad, PERIOD))).kind).toBe("drift");
  });

  test("bad input fails before any request", async () => {
    expect((eventList.args as any).safeParse({ from: "2030-02-30" }).success).toBe(false);
    expect((await failure(run([], { from: "2030-01-02", to: "2030-01-01" }))).kind).toBe("input");
  });
});

test("helpers", () => {
  const off = daysOff([["ÅBEN FREDAG", "Undtagelser: 5. og 12. februar samt 20. december - 4. januar.", "Kom den 19. februar."], ["Holdene er aflyst den 26. februar."]]);
  expect(["2031-02-05", "2031-02-12", "2031-12-27", "2032-01-02", "2031-02-19", "2031-02-26", "2031-12-19"].map((d) => isOff(off, d))).toEqual([true, true, true, true, false, false, false]);
  expect([momentOf("2027-01-08T16:00"), momentOf("2027-02-31T16:00"), momentOf("08.01.2027")]).toEqual([{ date: "2027-01-08", time: "16:00" }, null, null]);
  expect(["2031-07-04", "2031-12-26", "2031-06-27"].map((d) => isExcepted(["Fredag 16-19 (undtaget juli og julen)"], d))).toEqual([true, true, false]);
});
