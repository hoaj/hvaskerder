import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { priceOf, startOf, statusOf, timing } from "../src/lib/events";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => {
  home = tempHome();
  timing.pauseMs = 0;
});
afterEach(() => home.cleanup());

type Entry = { id: string; title: string; start: string; end?: string | null; link: string };
type Post = { text?: string | null; days?: string[] | string; booking?: string | null };
const entry = (id: string, start: string, over: Partial<Entry> = {}): Entry => ({ id, title: "Planted Koncert", start, end: start, link: "https://robertassociety.dk/events/planted/", ...over });
/** The site: its calendar, which answers with the events that start in the asked days, and its posts by id. */
const run = async (events: Entry[], posts: Record<string, Post>, args: Record<string, unknown>, calendar?: () => Response) => {
  const f = fakeFetch(({ url, body }) => {
    if (new URL(url).pathname === "/wp-admin/admin-ajax.php") {
      if (calendar) return calendar();
      const asked = new URLSearchParams(body);
      return Response.json({ success: true, data: { events: events.filter((e) => !/^\d{4}-/.test(e.start) || (e.start >= asked.get("start")! && e.start < asked.get("end")!)) } });
    }
    const ids = new URL(url).searchParams.get("include")!.split(",");
    return Response.json(ids.filter((id) => posts[id]).map((id) => ({ id: Number(id), acf: { event_description: posts[id]!.text ?? "", event_recurring_event_days: posts[id]!.days ?? "", booking_link: posts[id]!.booking ?? "" } })));
  });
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
const PERIOD = { from: "2030-12-01", to: "2030-12-14" };
const titles = (out: any) => out.events.map((e: any) => e.title);
const asked = (calls: { url: string; body?: unknown }[]) => calls.filter((c) => c.url.includes("admin-ajax")).map((c) => String(c.body));

describe("event list", () => {
  test("reads an event into a row, with one call for the calendar and one for the texts, saying what it is", async () => {
    const quiz = entry("901|2030-12-03", "2030-12-03T20:00", { title: "Quiz-aften p&#229; Roberta&#8217;s &amp; venner", end: "2030-12-03T22:00", link: "https://robertassociety.dk/events/quiz/" });
    const { out, calls } = await run([quiz], { 901: { text: "Kom til quiz &amp; hygge.\r\n\r\nDet er gratis at deltage.", days: ["2"], booking: "https://tickets.example/e/quiz/" } }, PERIOD);
    expect(asked(calls)).toEqual(["action=roberta_calendar_window&start=2030-12-01&end=2030-12-15"]);
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual(["/wp-admin/admin-ajax.php", "/wp-json/wp/v2/event"]);
    for (const c of calls) expect(c.headers["user-agent"]).toStartWith("hvaskerder ");
    expect(out).toMatchObject({ total: 1, complete: true, unreadable: 0 });
    expect(out.events).toEqual([
      {
        id: "901-2030-12-03",
        title: "Quiz-aften på Roberta’s & venner",
        date: "2030-12-03",
        time: "20:00",
        endTime: "22:00",
        venue: "Roberta's Society",
        address: "Møllegade 3A, 8000 Aarhus C",
        area: "aarhus",
        priceDKK: 0,
        free: true,
        priceText: "Gratis",
        soldOut: null,
        cancelled: false,
        url: "https://robertassociety.dk/events/quiz/?startdate=2030-12-03",
        ticketUrl: "https://tickets.example/e/quiz/",
        description: "Kom til quiz & hygge.\nDet er gratis at deltage.",
      },
    ]);
  });

  test("an event of one day, with no end, text, price or ticket", async () => {
    const { out } = await run([entry("902", "2030-12-05T17:00")], { 902: {} }, PERIOD);
    expect(out.events).toMatchObject([{ id: "902", time: "17:00", endTime: null, url: "https://robertassociety.dk/events/planted/", priceDKK: null, free: null, priceText: null, ticketUrl: null, description: null }]);
  });

  test("what is on most days of the week is left out, by its weekdays and not its name", async () => {
    const events = [entry("1|2030-12-03", "2030-12-03T07:00", { title: "Planted morgenbord" }), entry("2|2030-12-03", "2030-12-03T19:00", { title: "Planted middag" }), entry("3|2030-12-03", "2030-12-03T20:00", { title: "Planted quiz" }), entry("4|2030-12-06", "2030-12-06T18:00", { title: "Planted julefrokost" })];
    const { out } = await run(events, { 1: { days: ["1", "2", "3", "4", "5", "6", "0"] }, 2: { days: ["2", "3", "4", "5", "6"] }, 3: { days: ["2"] }, 4: { days: ["5", "6"] } }, PERIOD);
    expect(titles(out)).toEqual(["Planted quiz", "Planted julefrokost"]);
    expect(out).toMatchObject({ total: 2, complete: true, unreadable: 0 });
  });

  test("soonest first; sold out leaves the title, cancelled ones come only with --include-cancelled, a private party never", async () => {
    const events = [entry("5", "2030-12-07T21:00", { title: "D Koncert" }), entry("6", "2030-12-07T09:30", { title: "UDSOLGT &#8211; A Koncert" }), entry("7", "2030-12-07T10:00", { title: "AFLYST: B Koncert" }), entry("8", "2030-12-07T12:00", { title: "Cantina: Lukket for privat arrangement" })];
    const posts = { 5: {}, 6: {}, 7: {}, 8: {} };
    const rows = async (a: object) => (await run(events, posts, { ...PERIOD, ...a })).out.events.map((e: any) => [e.title, e.soldOut, e.cancelled]);
    expect(await rows({})).toEqual([["A Koncert", true, false], ["D Koncert", null, false]]);
    expect(await rows({ includeCancelled: true })).toEqual([["A Koncert", true, false], ["B Koncert", null, true], ["D Koncert", null, false]]);
  });

  test("a long period is asked for 42 days at a time, without a day twice", async () => {
    const days = ["2030-12-01", "2031-01-11", "2031-01-12", "2031-02-20"];
    const events = days.map((d, i) => entry(`${10 + i}`, `${d}T20:00`));
    const { out, calls } = await run(events, { 10: {}, 11: {}, 12: {}, 13: {} }, { from: "2030-12-01", to: "2031-02-20" });
    expect(asked(calls).map((b) => b.replace("action=roberta_calendar_window&", ""))).toEqual(["start=2030-12-01&end=2031-01-12", "start=2031-01-12&end=2031-02-21"]);
    expect(calls).toHaveLength(3);
    expect(out.events.map((e: any) => e.date)).toEqual(days);
    expect(out.complete).toBe(true);
    // and no more than four times
    const long = await run(events, { 10: {}, 11: {}, 12: {}, 13: {} }, { from: "2030-12-01", to: "2031-12-31" });
    expect(asked(long.calls)).toHaveLength(4);
    expect(long.out).toMatchObject({ total: 4, complete: false });
  });

  test("not complete: an unreadable event, one whose text is not there, the limit, and nothing at all", async () => {
    const ok = entry("20", "2030-12-05T20:00");
    expect((await run([ok, entry("21", "2030-12-06T20:00", { title: " " })], { 20: {}, 21: {} }, PERIOD)).out).toMatchObject({ total: 1, unreadable: 1, complete: false });
    expect((await run([ok, entry("21", "snart")], { 20: {}, 21: {} }, PERIOD)).out).toMatchObject({ total: 1, unreadable: 1, complete: false });
    expect((await run([ok, entry("21", "2030-12-06T20:00")], { 20: {} }, PERIOD)).out).toMatchObject({ total: 1, unreadable: 1, complete: false }); // it may be a daily offer
    const cut = (await run([ok, entry("21", "2030-12-06T20:00")], { 20: {}, 21: {} }, { ...PERIOD, limit: 1 })).out;
    expect([cut.total, cut.events.length, cut.complete]).toEqual([2, 1, false]);
    const none = await run([], {}, PERIOD);
    expect(none.out).toMatchObject({ events: [], complete: false });
    expect(none.calls).toHaveLength(1);
  });

  test("an answer of another shape is Drift", async () => {
    expect((await failure(run([], {}, PERIOD, () => Response.json({ success: true, data: { days: [] } })))).kind).toBe("drift");
    expect((await failure(run([entry("30", "snart")], { 30: {} }, PERIOD))).kind).toBe("drift");
  });

  test("bad input fails before any request", async () => {
    expect((eventList.args as any).safeParse({ from: "2030-02-30" }).success).toBe(false);
    expect((await failure(run([], {}, { from: "2030-12-02", to: "2030-12-01" }))).kind).toBe("input");
  });
});

test("the day and the start; midnight is no time", () => {
  expect([startOf("2030-12-03T20:00"), startOf("2030-12-03T00:00"), startOf("2030-12-03")]).toEqual([{ date: "2030-12-03", time: "20:00" }, { date: "2030-12-03", time: null }, { date: "2030-12-03", time: null }]);
  expect([startOf("2030-02-30T20:00"), startOf("snart"), startOf(null)]).toEqual([null, null, null]);
});

test("the price in the event's own words, and not another one there", () => {
  for (const words of ["Gratis entré", "Det er helt gratis – kig forbi", "Det koster ingenting", "Pris: Gratis", "Gratis a cappella-koncert med et kor", "Deltagelse er gratis", "Koncerten er gratis. Middagen før koster 139 kr. pr. person. Pris: 139 kr."]) expect([words, priceOf(words).free]).toEqual([words, true]);
  for (const [words, priceText] of [["Pris: 975DKK pr. person", "975 kr."], ["Pris: 130,-", "130 kr."], ["Pris kr. 625,- inkl. frokost", "625 kr."], ["Billetprisen er 395 kr. pr. person", "395 kr."], ["Entré: 45 kr.", "45 kr."], ["Det koster 50 kr. at deltage", "50 kr."], ["Pris fra 1.249 kr.", "Fra 1249 kr."], ["- Fri adgang til spil\nPris: 299 kr.", "299 kr."]] as const) expect([words, priceOf(words).priceText]).toEqual([words, priceText]);
  for (const words of ["Et glas vin til en værdi af 49 kr.", "Han vandt prisen for Årets Debut 2020", "Med gratis mad", ""]) expect([words, priceOf(words)]).toEqual([words, { priceDKK: null, free: null, priceText: null }]);
});

test("a status is a word of its own beside the title", () => {
  expect(statusOf("Planted Quiz (AFLYST)")).toEqual({ title: "Planted Quiz", soldOut: null, cancelled: true });
  expect(statusOf("UDSOLGT: Planted Quiz")).toEqual({ title: "Planted Quiz", soldOut: true, cancelled: false });
  for (const title of ["Planted Aflyst Quiz", "Planted Quiz - januar"]) expect(statusOf(title)).toEqual({ title, soldOut: null, cancelled: false });
});
