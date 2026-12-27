import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { clockOf, literalOf, timing } from "../src/lib/events";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => (home = tempHome()));
afterEach(() => home.cleanup());
const real = { ...timing };
beforeAll(() => void (timing.pauseMs = 0));
afterAll(() => void Object.assign(timing, real));

const SITE = "https://www.tankenkiosk.dk/pages/aktiviteter";
type E = { location?: string; weekday?: number | string; date?: string; title?: string; start?: string; end?: string; url?: string };
/** An entry as the calendar's script writes it: keys without quotes. */
const entry = (e: E = {}) =>
  `    {\n${Object.entries({ location: "guldbergsgade", weekday: e.date ? undefined : 3, title: "Planted Quiz", start: "19:00", end: "20:30", url: "/pages/aktiviteter/planted.html", ...e })
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `        ${k}: ${JSON.stringify(v)}`)
    .join(",\n")}\n    }`;
/** The script, as captured: the data, then the code that draws the calendar from it. */
const script = (entries: E[], places = ["graven", "guldbergsgade", "vestergade"]) =>
  `"use strict";\n\n/* #region DATA */\n\nconst eventData = [\n${entries.map(entry).join(",\n")}\n];\n\nconst locations = {\n${places
    .map((p) => `    ${p}: {\n        name: "${p}",\n        hours: [\n            "09.00 - 23.00",\n            "10.00 - 22.00"\n        ]\n    }`)
    .join(",\n\n")}\n};\n\nconst weekdays = [\n    "Mandag", "Tirsdag"\n];\nfunction eventsForDate(date) {\n    return eventData.filter((event) => event.weekday === date.getDay());\n}\n`;
const page = (text = "Der er præmier.") =>
  `<!DOCTYPE html><html lang="da"><body><main class="event-detail"><h1>Planted</h1><p class="detail-schedule">Hver onsdag klokken <time datetime="19:00">19.00</time></p>
   <p class="detail-intro">\n  Hver onsdag er der<br>quiz. \n</p><div class="detail-content"><div class="detail-description"><p>\n ${text}<br><br>\n Mød op! </p>\n<p> </p><p>Vi ses</p></div></div></main></body></html>`;

/** Answers the calendar's script with `js`, and each activity's page with `pages[name]` (default: `page()`). */
const run = async (js: string, args: Record<string, unknown>, pages: Record<string, number | string> = {}) => {
  const f = fakeFetch((req) => {
    const name = new URL(req.url).pathname.split("/").at(-1)!;
    if (name === "aktiviteter.js") return new Response(js, { headers: { "content-type": "text/javascript" } });
    const own = pages[name] ?? page();
    return typeof own === "number" ? new Response("<!doctype html><html></html>", { status: own, headers: { "content-type": "text/html" } }) : new Response(own, { headers: { "content-type": "text/html" } });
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

// 2 January 2031 is a Thursday.
const WEEKS = { from: "2031-01-01", to: "2031-01-14" };
const starts = (out: any) => out.events.map((e: any) => `${e.date} ${e.time} ${e.title}`);

describe("event list", () => {
  test("a weekly rule is a row on each of its days: the script once, the activity's page once, saying what it is", async () => {
    const { out, calls } = await run(script([{}]), WEEKS);
    expect(calls.map((c) => c.url)).toEqual([`${SITE}/aktiviteter.js`, `${SITE}/planted.html`]);
    expect(calls.every((c) => c.headers["user-agent"] === "hvaskerder (+https://github.com/hoaj/hvaskerder)")).toBe(true);
    expect(out).toMatchObject({ complete: true, unreadable: 0 });
    expect(starts(out)).toEqual(["2031-01-01 19:00 Planted Quiz", "2031-01-08 19:00 Planted Quiz"]);
    expect(out.events[0]).toEqual({
      id: "guldbergsgade-planted-quiz-2031-01-01-1900",
      title: "Planted Quiz",
      date: "2031-01-01",
      time: "19:00",
      endTime: "20:30",
      venue: "Tanken i Guldbergsgade",
      address: "Ahornsgade 24, 2200 København N",
      area: "kbh",
      priceDKK: null,
      free: null,
      priceText: null,
      cancelled: false,
      url: `${SITE}/planted.html`,
      ticketUrl: null,
      description: "Hver onsdag er der quiz.\nDer er præmier. Mød op!\nVi ses",
    });
  });

  test("weekdays as JavaScript counts them, 0 for Sunday, across a change to summer time", async () => {
    // summer time begins on 30 March 2031
    const { out } = await run(script([{ weekday: 0, title: "Søndag" }, { weekday: 1, title: "Mandag" }]), { from: "2031-03-24", to: "2031-04-06" });
    expect(starts(out)).toEqual(["2031-03-24 19:00 Mandag", "2031-03-30 19:00 Søndag", "2031-03-31 19:00 Mandag", "2031-04-06 19:00 Søndag"]);
  });

  test("only the city's place; Odense's is in no city", async () => {
    const js = script([{ title: "Nørrebro" }, { location: "graven", title: "Aarhus" }, { location: "vestergade", title: "Odense" }]);
    expect((await run(js, WEEKS)).out.events.map((e: any) => [e.title, e.area])).toEqual([["Nørrebro", "kbh"], ["Nørrebro", "kbh"]]);
    const { out } = await run(js, { ...WEEKS, city: "aarhus" });
    expect(out.events[0]).toMatchObject({ id: "graven-aarhus-2031-01-01-1900", title: "Aarhus", venue: "Tanken i Graven", address: "Graven 26, 8000 Aarhus C", area: "aarhus" });
  });

  test("an activity on one date, among the weekly ones by its start", async () => {
    const { out } = await run(script([{}, { date: "2031-01-08", title: "Koncert", start: "9:30", end: "" }, { date: "2031-02-08", title: "Senere" }]), WEEKS);
    expect(starts(out)).toEqual(["2031-01-01 19:00 Planted Quiz", "2031-01-08 09:30 Koncert", "2031-01-08 19:00 Planted Quiz"]);
    expect(out.events[1].endTime).toBeNull();
  });

  test("an activity that links elsewhere, or to nothing, keeps its day and has no text", async () => {
    const { out, calls } = await run(script([{ url: "https://example.com/event" }, { title: "Uden", start: "20:00", url: "" }]), { from: "2031-01-01" });
    expect(calls).toHaveLength(1);
    expect(out.events.map((e: any) => [e.url, e.description])).toEqual([["https://example.com/event", null], [`${SITE}/aktiviteter.html?location=guldbergsgade`, null]]);
    expect(out.complete).toBe(true);
  });

  test("a page that is gone costs its text alone; when none can be read it is drift", async () => {
    const js = script([{}, { title: "Løb", start: "20:00", url: "/pages/aktiviteter/gone.html" }]);
    const { out } = await run(js, { from: "2031-01-01" }, { "gone.html": 404 });
    expect(out.events.map((e: any) => !!e.description)).toEqual([true, false]);
    expect((await failure(run(js, { from: "2031-01-01" }, { "gone.html": 404, "planted.html": "<!doctype html><html><body>Ny side</body></html>" }))).kind).toBe("drift");
  });

  test("a cancelled one only with --include-cancelled", async () => {
    const js = script([{ title: "AFLYST: Quiz" }]);
    expect((await run(js, WEEKS)).out).toMatchObject({ complete: true, events: [] });
    expect((await run(js, { ...WEEKS, includeCancelled: true })).out.events).toMatchObject([{ cancelled: true }, { cancelled: true }]);
  });

  test("today is complete, since a weekly rule stays; the past, an unreadable entry, --limit and an empty calendar are not", async () => {
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
    expect((await run(script([{}]), { from: today })).out.complete).toBe(true);
    expect((await run(script([{}]), { from: "2026-01-01", to: "2026-01-31" })).out.complete).toBe(false);
    expect((await run(script([{}, { start: "Aften" }]), WEEKS)).out).toMatchObject({ complete: false, unreadable: 1, events: [{}, {}] });
    expect((await run(script([{}, { location: "graven", start: "Aften" }]), WEEKS)).out).toMatchObject({ complete: true, unreadable: 0 });
    expect((await run(script([{}]), { ...WEEKS, to: "9999-12-31", limit: 1 })).out).toMatchObject({ complete: false, events: [{ date: "2031-01-01" }] });
    expect((await run(script([]), WEEKS)).out).toMatchObject({ complete: false, events: [] });
  });

  test("a calendar without its data, with a place gone, or with nothing that can be read is drift", async () => {
    for (const js of ["fetch('/api/events')", script([{}], ["graven", "vestergade"]), script([{ weekday: "Onsdag" }]), script([{ start: "" }])]) {
      expect((await failure(run(js, WEEKS))).kind).toBe("drift");
    }
  });

  test("--to before --from is an input failure", async () => {
    expect((await failure(run(script([]), { from: "2031-01-31", to: "2031-01-01" }))).kind).toBe("input");
  });
});

test("a literal ends at its own bracket, past brackets in strings and comments; one with code in it is none", () => {
  const js = `const xs = [\n  { a: "]", b: 'x}', }, // one ]\n  /* { */ { a: [1, 2] },\n];\nconst o = { p: { q: 1 } };\nconst f = [load()];\n// const c = [1];`;
  expect(literalOf(js, "xs")).toEqual([{ a: "]", b: "x}" }, { a: [1, 2] }]);
  expect(literalOf(js, "o")).toEqual({ p: { q: 1 } });
  expect([literalOf(js, "f"), literalOf(js, "c"), literalOf(js, "gone")]).toEqual([undefined, undefined, undefined]);
});

test("a clock", () => {
  expect(["17:00", "9:05", "24:00", "19.00", "", null].map(clockOf)).toEqual(["17:00", "09:05", null, null, null, null]);
});
