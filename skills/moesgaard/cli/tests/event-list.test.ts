import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import eventList, { pause } from "../src/commands/event-list";
import { lines, priceOf, selectEvents, toRow, type Entry } from "../src/lib/events";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome, type Recorded } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => {
  home = tempHome();
  pause.ms = 0;
});
afterEach(() => home.cleanup());

// the museum's own way of writing a tour; the names and the text are planted
const TOUR =
  '<p><strong>Tag med ind i en planted verden.</strong></p><p class="MsoNormal">&nbsp;</p><h4 class="MsoNormal">Praktiske oplysninger<span style="font-family: Arial, sans-serif;">   </span></h4>' +
  '<ul><li><p class="MsoNormal">Pris: 150 kr. for voksne, 100 kr. for børn og unge under 18 år.</p></li>' +
  '<li><p class="MsoNormal">Pris for Klub Moesgaardmedlemmer: 100 kr.<strong> </strong><a href="https://shop.moesgaardmuseum.dk/login/"><strong>Log ind</strong></a> for at k<span>ø</span>be billetter med rabat.</p></li>' +
  '<li><p class="MsoNormal">Husk at billetten til den guidede tur ikke inkluderer entré.</p></li></ul>';

const entry = (event: Partial<Entry["event"]> = {}, when: Partial<Entry["event_date"]> = {}): Entry => ({
  event: { id: "event-1", title: "Planted", description: TOUR, type: "guided_tours:guided_tour", url: "/besoeg-os/kalender/guidet-tur-planted", cta_url: "https://shop.moesgaardmuseum.dk/dk/guidet-tur-planted", ...event },
  event_date: { id: "showing-1", start_date: "2030-03-20T10:30:00", end_date: "2030-03-20T11:30:00", tag: "", ...when },
});
const row = (...o: Parameters<typeof entry>) => toRow(entry(...o))!;

/** The feed's answer: the entries by date. */
const feed = (entries: Entry[], hasMore = false) => {
  const days = new Map<string, Entry[]>();
  for (const e of entries) {
    const date = e.event_date.start_date.slice(0, 10);
    days.set(date, [...(days.get(date) ?? []), e]);
  }
  return new Response(JSON.stringify({ events: [...days].map(([date, events]) => ({ date, events })), total: 1, hasMore }), { headers: { "content-type": "application/json" } });
};
const run = async (handler: (req: Recorded) => Response, args: Record<string, unknown> = { from: "2030-03-01", to: "2030-03-31" }) => {
  const f = fakeFetch(handler);
  const c = new Client(site, makeDeps(f.fetch, home.dir).deps, { confirm: false });
  const out = (await eventList.run((eventList.args as any).parse(args), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} })) as any;
  return { out: eventList.output!.parse(out) as any, calls: f.calls };
};

describe("a row", () => {
  test("a guided tour, with its kind before the exhibition's name", () => {
    expect(row()).toEqual({
      id: "showing-1", eventId: "event-1", title: "Guidet tur: Planted", type: "guided_tour", date: "2030-03-20", time: "10:30", endTime: "11:30",
      venue: "Moesgaard Museum", address: "Moesgård Allé 15, 8270 Højbjerg", area: "aarhus",
      priceDKK: 150, free: false, priceText: "150 kr. for voksne, 100 kr. for børn og unge under 18 år (entré ikke inkluderet)", ageFrom: null, soldOut: null, cancelled: false,
      url: "https://moesgaardmuseum.dk/besoeg-os/kalender/guidet-tur-planted", ticketUrl: "https://shop.moesgaardmuseum.dk/dk/guidet-tur-planted",
      description:
        "Tag med ind i en planted verden.\nPraktiske oplysninger\nPris: 150 kr. for voksne, 100 kr. for børn og unge under 18 år.\nPris for Klub Moesgaardmedlemmer: 100 kr. Log ind for at købe billetter med rabat.\nHusk at billetten til den guidede tur ikke inkluderer entré.",
    });
  });
  test("a title that says what it is stays as it is", () => {
    expect(row({ title: "Omvisning i Planted" }).title).toBe("Omvisning i Planted");
    expect(row({ title: "Familietur" }).title).toBe("Familietur");
    expect(row({ title: "Foredrag: Planted ", type: "lectures_and_conversations:lecture" })).toMatchObject({ title: "Foredrag: Planted", type: "lecture" });
    expect(row({ type: "lectures_and_conversations" })).toMatchObject({ title: "Planted", type: "lectures_and_conversations" });
    expect(row({ type: "" }).type).toBeNull();
  });
  test("no end, an end on another day, and midnight for no time", () => {
    expect(row({}, { end_date: "" })).toMatchObject({ time: "10:30", endTime: null });
    expect(row({}, { end_date: "2030-03-22T16:00:00" }).endTime).toBeNull();
    expect(row({}, { start_date: "2030-03-20T00:00:00", end_date: "" })).toMatchObject({ date: "2030-03-20", time: null });
  });
  test("sold out, cancelled and postponed, in the title or on the showing", () => {
    expect(row({ title: "Planted - UDSOLGT" }).soldOut).toBe(true);
    expect(row({}, { tag: "Udsolgt" }).soldOut).toBe(true);
    expect(row({ title: "AFLYST: Planted" }).cancelled).toBe(true);
    expect(row({}, { tag: "Udskudt" }).cancelled).toBe(true);
  });
  test("no start or title to read is no row", () => {
    expect(toRow(entry({ title: " " }))).toBeNull();
    expect(toRow(entry({}, { start_date: "20. marts" }))).toBeNull();
    expect(toRow(entry({}, { start_date: "2030-02-31T10:00:00" }))).toBeNull();
  });
});

describe("price", () => {
  const price = (html: string) => priceOf(lines(html));
  test("an inline tag in the line, the members' price before it", () => {
    expect(price('<p>Pris for Klub Moesgaard medlemmer: 100 kr.</p><p><strong>Pris:</strong>&nbsp;150<span> </span>kr. voksne, 100 kr. for unge under 18 <span>å</span>r</p>')).toEqual({
      priceDKK: 150, free: false, priceText: "150 kr. voksne, 100 kr. for unge under 18 år", ageFrom: null,
    });
  });
  test("free", () => expect(price("<p>Pris:&nbsp;Gratis</p>")).toEqual({ priceDKK: 0, free: true, priceText: "Gratis", ageFrom: null }));
  test("free with an entrance ticket is not free", () => expect(price("<p>Pris: Gratis med entrébillet</p>")).toMatchObject({ priceDKK: null, free: null, priceText: "Gratis med entrébillet" }));
  test("an age limit is no part of the price", () => {
    expect(price("<p>Pris: 1.350 kr. voksne. Aldersgrænse: Fra 18 år og op.</p>")).toEqual({ priceDKK: 1350, free: false, priceText: "1.350 kr. voksne", ageFrom: 18 });
  });
  test("a text without one", () => expect(price("<p>En aften på museet.</p>")).toEqual({ priceDKK: null, free: null, priceText: null, ageFrom: null }));
});

describe("event list", () => {
  test("one request for the period; only its dates, soonest first; no journey, and a cancelled event only when asked for", async () => {
    const all = [
      entry({ id: "e2", title: "Foredrag", type: "lecture" }, { id: "s2", start_date: "2030-03-20T19:00:00", end_date: "2030-03-20T20:15:00" }),
      entry(),
      entry({ title: "Aflyst: Planted" }, { id: "s3" }),
      entry({ title: "Rejse til Mexico med et rejsebureau ", type: "" }, { id: "s4", start_date: "2030-03-21T00:00:00", end_date: "" }),
      entry({}, { id: "s5", start_date: "2030-04-01T10:30:00" }),
    ];
    const { out, calls } = await run(() => feed(all));
    expect(out).toMatchObject({ total: 2, complete: true, unreadable: 0 });
    expect(out.events.map((e: any) => e.id)).toEqual(["showing-1", "s2"]);
    expect(calls).toHaveLength(1);
    expect(Object.fromEntries(new URL(calls[0]!.url).searchParams)).toEqual({ queryByDate: "true", dateFilter: "all_dates", limit: "100", offset: "0" });
    expect((await run(() => feed(all), { from: "2030-03-01", to: "2030-03-31", includeCancelled: true })).out.events.map((e: any) => e.id)).toEqual(["showing-1", "s3", "s2"]);
  });

  test("the next page is read only while the period may go on in it", async () => {
    const pages = [feed([entry(), entry({}, { id: "s2", start_date: "2030-03-20T12:15:00" })], true), feed([entry({}, { id: "s3", start_date: "2030-03-20T13:45:00" }), entry({}, { id: "s4", start_date: "2030-04-02T10:30:00" })], true)];
    let n = 0;
    const { out, calls } = await run(() => pages[n++]!);
    expect(out).toMatchObject({ total: 3, complete: true });
    expect(calls.map((c) => new URL(c.url).searchParams.get("offset"))).toEqual(["0", "2"]);
  });

  test("not complete: pages left, an empty page, an unreadable event, more than the limit, nothing at all", async () => {
    const endless = await run(() => feed([entry()], true));
    expect(endless.calls).toHaveLength(5);
    expect(endless.out.complete).toBe(false);
    const stuck = await run(() => feed([], true));
    expect(stuck.calls).toHaveLength(1);
    expect(stuck.out.complete).toBe(false);
    expect((await run(() => feed([entry(), entry({ title: "" })]))).out).toMatchObject({ total: 1, unreadable: 1, complete: false });
    expect((await run(() => feed([entry(), entry()]), { from: "2030-03-01", to: "2030-03-31", limit: 1 })).out).toMatchObject({ total: 2, complete: false });
    expect((await run(() => feed([]))).out).toMatchObject({ total: 0, complete: false });
  });

  test("an unreadable event outside the period, or a period with none, leaves it complete", async () => {
    expect((await run(() => feed([entry(), entry({ title: "" }, { start_date: "2030-05-01T10:00:00" })]))).out).toMatchObject({ unreadable: 0, complete: true });
    expect((await run(() => feed([entry()]), { from: "2030-03-01" })).out).toMatchObject({ total: 0, complete: true });
  });

  test("today is complete only before any of it has begun", () => {
    const at = (now: string, from = "2030-03-20") => selectEvents([entry()], { now, from, to: "2030-03-21", includeCancelled: false, limit: 40, truncated: false }).complete;
    expect(at("2030-03-20 03:05:00")).toBe(true);
    expect(at("2030-03-20 10:31:00")).toBe(false);
    expect(at("2030-03-19 23:00:00")).toBe(true);
    expect(at("2030-03-20 03:05:00", "2030-03-19")).toBe(false);
  });

  test("--to before --from is an input failure", () => expect(run(() => feed([]), { from: "2030-03-02", to: "2030-03-01" })).rejects.toMatchObject({ kind: "input" }));
});
