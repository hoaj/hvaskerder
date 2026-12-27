import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { hoursOf, nameOf, plain, priceOf, statusOf, timing } from "../src/lib/events";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => (home = tempHome()));
afterEach(() => home.cleanup());
const real = { ...timing };
beforeAll(() => void (timing.pauseMs = 0));
afterAll(() => void Object.assign(timing, real));

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json; charset=UTF-8" } });
const page = (events: unknown[], totalPages = 1) => ({ events, rest_url: "https://faellesskabetshus.dk/", total: events.length, total_pages: events.length ? totalPages : 0 });
/** Runs the command on the answers, one per page asked for. */
const run = async (answers: unknown[], args: Record<string, unknown>) => {
  let i = 0;
  const f = fakeFetch(() => json(answers[Math.min(i++, answers.length - 1)]));
  const c = new Client(site, makeDeps(f.fetch, home.dir).deps, { confirm: false });
  const out = (await eventList.run((eventList.args as any).parse(args), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} })) as any;
  eventList.output!.parse(out);
  return { out, calls: f.calls };
};
const PERIOD = { from: "2031-01-10", to: "2031-01-31" };
const list = async (events: unknown[], args: Record<string, unknown> = PERIOD) => (await run([page(events)], args)).out;
const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    if (e instanceof Failure) return e;
    throw e;
  }
  throw new Error("expected a Failure");
};

// An entry of the calendar, as captured.
const event = (over: Record<string, unknown> = {}) => ({
  id: 9001,
  status: "publish",
  title: "Yoga &#038; ro",
  description: "<p>Planted <b>yoga</b> for alle.</p>\n<p>Klippekort á 10 klasser for 400 kr. eller drop in for 50 kr. pr. klasse.</p>",
  url: "https://faellesskabetshus.dk/event/planted-yoga/",
  all_day: false,
  start_date: "2031-01-12 19:00:00",
  end_date: "2031-01-12 20:15:00",
  cost: "",
  website: "",
  organizer: [],
  venue: [],
  ...over,
});

describe("event list", () => {
  test("reads an entry into a row, with one honest request for the period", async () => {
    const { out, calls } = await run([page([event()])], PERIOD);
    expect(calls).toHaveLength(1);
    const url = new URL(calls[0]!.url);
    expect([url.origin, url.pathname, Object.fromEntries(url.searchParams)]).toEqual([
      "https://faellesskabetshus.dk",
      "/wp-json/tribe/events/v1/events",
      { ends_after: "2031-01-08", starts_before: "2031-01-31", per_page: "50", page: "1" },
    ]);
    expect(new Headers(calls[0]!.headers as any).get("user-agent")).toBe("hvaskerder (+https://github.com/hoaj/hvaskerder)");
    expect(out).toEqual({
      source: "Fællesskabets Hus (faellesskabetshus.dk)",
      total: 1,
      complete: true,
      unreadable: 0,
      events: [
        {
          id: "9001",
          title: "Yoga & ro",
          date: "2031-01-12",
          time: "19:00",
          endTime: "20:15",
          venue: "Fællesskabets Hus",
          address: "Ringen 6, 8200 Aarhus N",
          area: "aarhus",
          organizer: null,
          priceDKK: 50,
          free: false,
          priceText: "50 kr.",
          soldOut: null,
          cancelled: false,
          url: "https://faellesskabetshus.dk/event/planted-yoga/",
          ticketUrl: null,
          description: "Planted yoga for alle. Klippekort á 10 klasser for 400 kr. eller drop in for 50 kr. pr. klasse.",
        },
      ],
    });
  });

  test("services, private hire, meetings, courses and bookings with no name are left out", async () => {
    const out = await list([
      event({ id: 1, title: "Gudstjeneste" }),
      event({ id: 2, title: "Familiegudstjeneste m. spisning" }),
      event({ id: 3, title: "Lukket: privat arrangement" }),
      event({ id: 4, title: "Generalforsamling" }),
      event({ id: 5, title: "Planted keramik", description: "<p>Et kursus over 6 gange.</p>" }),
      event({ id: 6, title: "", description: "" }),
      event({ id: 7, title: "Dansefest", description: "" }),
    ]);
    expect(out.events.map((e: any) => e.title)).toEqual(["Dansefest"]);
    expect(out).toMatchObject({ complete: true, unreadable: 0 });
  });

  test("what the house books for itself is left out: getting ready, cleaning, its committees, tours for a party, rehearsals", async () => {
    const own = ["Reservere til forberedelse", "Forberedelse og oprydning", "Forberedelse til koncert", "Rengøring", "Møde biografudvalget", "Biografudvalgsmøde", "Biografmøde", "Flygelet bliver stemt", "Rundvisning i FH", "Fremvisning", "Planted kor øve aften", "Lørdagsdåb"];
    const open = ["Biograf", "Koncert med flygel", "Et udvalg af sange", "Musikforedrag"];
    const out = await list([...own, ...open].map((title, i) => event({ id: i + 1, title, description: "" })));
    expect(out.events.map((e: any) => e.title)).toEqual(open);
  });

  test("cancelled or full, when the text begins by saying so", async () => {
    const out = await list(
      [
        event({ id: 1, title: "Folkekøkken", description: "<p>Desværre aflyst da for få tilmeldte. Planted er igen vært.</p>" }),
        event({ id: 2, title: "Ceremoni", description: "<p>ALLE PLADSER ER FYLDT OP</p>" }),
        event({ id: 3, title: "Dans", description: "<p>Du skal være fyldt 18 år. Tilmeldingen betales ikke tilbage, hvis dansen er aflyst.</p>" }),
      ],
      { ...PERIOD, includeCancelled: true },
    );
    expect(out.events.map((e: any) => [e.title, e.cancelled, e.soldOut])).toEqual([["Folkekøkken", true, null], ["Ceremoni", false, true], ["Dans", false, null]]);
  });

  test("the hour in the title goes before the booking's", async () => {
    const out = await list([event({ title: "Fællessang kl 19.30", description: "", start_date: "2031-01-14 18:00:00", end_date: "2031-01-14 22:00:00" })]);
    expect(out.events).toMatchObject([{ time: "19:30", endTime: null }]);
  });

  test("an entry with no title is named by its one line of text, at the hour the text says", async () => {
    const out = await list([event({ title: "", description: "<p>Romankoncert med Planted, kl. 19.30</p>", start_date: "2031-01-14 17:00:00", end_date: "2031-01-14 22:30:00" })]);
    expect(out.events).toMatchObject([{ title: "Romankoncert med Planted", time: "19:30", endTime: null }]);
  });

  test("cancelled only on request; days in one entry are counted, not guessed", async () => {
    const entries = [event({ id: 1, title: "AFLYST: Yoga" }), event({ id: 2, title: "Lejr", start_date: "2031-01-20 10:00:00", end_date: "2031-01-22 16:00:00" })];
    expect(await list(entries)).toMatchObject({ events: [], complete: false, unreadable: 1 });
    expect((await list(entries, { ...PERIOD, includeCancelled: true })).events).toMatchObject([{ title: "Yoga", cancelled: true }]);
  });

  test("follows the pages, and says when the list was cut", async () => {
    const { out, calls } = await run([page([event({ id: 1 })], 2), page([event({ id: 2 }), event({ id: 1 })], 2)], PERIOD);
    expect(calls).toHaveLength(2);
    expect(out).toMatchObject({ total: 2, complete: true });
    expect((await run([page([event({ id: 1 }), event({ id: 2 })])], { ...PERIOD, limit: 1 })).out).toMatchObject({ total: 2, complete: false, events: [{}] });
    expect((await run([page([event()], 99)], PERIOD)).out.complete).toBe(false);
  });

  test("an empty calendar is an empty list, a changed one Drift", async () => {
    expect(await list([])).toMatchObject({ events: [], complete: true });
    expect((await failure(list([event({ start_date: "søndag" })]))).kind).toBe("drift");
    expect((await failure(run([{ hello: 1 }], PERIOD))).kind).toBe("drift");
  });
});

test("the hours of the booking give way to the event's own", () => {
  expect(hoursOf("15:00", "22:30", "Ceremonien er fra kl. 18-21.")).toEqual({ time: "18:00", endTime: "21:00" });
  expect(hoursOf("17:00", "22:00", "Dørene åbner kl. 18")).toEqual({ time: "17:00", endTime: "22:00" });
  expect(hoursOf("19:00", "20:15", "Vi begynder kl. 19.00, og kl. 20 er der te")).toEqual({ time: "19:00", endTime: "20:15" });
  expect(hoursOf("19:00", "20:15", "Kom kl. 10")).toEqual({ time: "19:00", endTime: "20:15" });
  expect(hoursOf("19:00", null, "kl. 20")).toEqual({ time: "19:00", endTime: null });
});

test("the price is the page's own", () => {
  expect(priceOf("Gratis", "Pris: Kun 50 kr. pr. billet")).toMatchObject({ priceDKK: 50, free: false });
  expect(priceOf("Gratis", "")).toEqual({ priceDKK: 0, free: true, priceText: "Gratis" });
  expect(priceOf("120", "")).toMatchObject({ priceDKK: 120 });
  expect(priceOf("", "Gratis adgang for alle")).toMatchObject({ free: true });
  expect(priceOf("", "Kom og dans")).toEqual({ priceDKK: null, free: null, priceText: null });
});

test("titles and texts", () => {
  expect(plain("<p>Fri &amp; glad<br/>aften</p>")).toBe("Fri & glad aften");
  expect(statusOf("Udsolgt - Planted")).toEqual({ title: "Planted", soldOut: true, cancelled: false });
  expect(statusOf("Yoga (udskudt fra 5. januar)").cancelled).toBe(false);
  expect(nameOf({ title: "", description: "Planted. ".repeat(20) } as any)).toBeNull();
});
