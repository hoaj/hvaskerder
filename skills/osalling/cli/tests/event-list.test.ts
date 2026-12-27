import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { deflateSync } from "node:zlib";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { aboutOf, daysOf, programmesOf, rowsOf, timing, wordsOf } from "../src/lib/events";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => (home = tempHome()));
afterEach(() => home.cleanup());
const real = { ...timing };
beforeAll(() => void (timing.pauseMs = 0));
afterAll(() => void Object.assign(timing, real));

const MONTHS = ["Januar", "Februar", "Marts", "April", "Maj", "Juni"];
const WEEKDAYS = ["Sø", "Ma", "Ti", "On", "To", "Fr", "Lø"];
/** The calendar's words for the first half of 2031, with `notes` by date: a week's number on Mondays, the month's name last. */
const words = (notes: Record<string, string[]>, year = 2031): string[] => {
  const out = [String(year), "Øsal Lings program 1. halvår "];
  for (let m = 0; m < 6; m++) {
    for (const d = new Date(Date.UTC(year, m, 1)); d.getUTCMonth() === m; d.setUTCDate(d.getUTCDate() + 1)) {
      const day = WEEKDAYS[d.getUTCDay()]!;
      out.push(day, String(d.getUTCDate()), ...(day === "Ma" ? ["7"] : []), ...(notes[d.toISOString().slice(0, 10)] ?? []));
    }
    out.push(MONTHS[m]!);
  }
  return out;
};
/** A PDF as the calendar's maker writes it: one compressed page of Latin-1 text, and a picture. */
const pdf = (list: string[]): Uint8Array<ArrayBuffer> => {
  const text = list.map((w) => `BT 0 Tr 0.000000 w ET BT 2.6 477.2 Td [(${w.replace(/[\\()]/g, "\\$&")})] TJ ET`).join("\n");
  const page = deflateSync(Buffer.from(text, "latin1"));
  return new Uint8Array(
    Buffer.concat([Buffer.from(`%PDF-1.7\n8 0 obj\n<</Filter /FlateDecode /Length ${page.length}>> stream\n`), page, Buffer.from("\nendstream\nendobj\n9 0 obj\n<</Filter /DCTDecode /Length 4>> stream\n\xff\xd8\xff\xd9\nendstream\nendobj\n%%EOF", "latin1")]),
  );
};
const NOTES = {
  "2031-01-06": ["kl. 19 - 20.30: Mandagsmeditation"],
  "2031-01-10": ["kl.15-18: Åbent tempel & bogcafé", "kl. 19 - 21: undervisning (Lo Djong)", "m. Ven. Planted"],
  "2031-01-09": ["kl. 19 - 20.30: Recovery Dharma"],
  "2031-01-11": ["kl. 16 - ca. 21: Losar, Tibetansk nytårsfest"],
  "2031-01-12": ["2. planteddag", "kl. 16 - 17: ØSLs ordinære generalforsamling", "kl. 18: Film"],
};
const FILE = "Forelbig-SL-kalender-1-halvar-31-p3me.pdf";
const CDN = "https://static1.squarespace.com/static/61/t/6b/Forel%C3%B8big+kalender.pdf";
const html = (body: string) => new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } });
const page = (lines: string[]) => html(`<!DOCTYPE html><html><body><header><a href="/s/other-program.pdf">x</a></header><main id="page">${lines.map((l) => `<p>${l}</p>`).join("")}</main></body></html>`);
const FOOT = ["Øsal Ling - Lysets Have", "Fredensgade 39 C", "planted@example.com"];

const run = async (args: Record<string, unknown>, file: Uint8Array<ArrayBuffer> | string = pdf(words(NOTES)), to = CDN, links = `<a href="/s/${FILE}">HER</a>`) => {
  const f = fakeFetch((req) => {
    const url = new URL(req.url);
    if (url.pathname === "/dagskalender") return page([`Program for 1. halvår ${links}`]);
    if (url.pathname.startsWith("/s/")) return new Response(null, { status: 302, headers: { location: to } });
    if (url.host === "static1.squarespace.com") return new Response(file, { headers: { "content-type": "application/pdf" } });
    if (url.pathname === "/new-page-1") return page(["Mandags meditation", "3 perioder på hver 20 min.", "Deltagergebyr: 40 kr. og gratis for støttemedlemmer.", ...FOOT]);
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
const WEEK = { from: "2031-01-06", to: "2031-01-12" };

describe("event list", () => {
  test("reads the programme's file from the site's file host, and the Monday's own page", async () => {
    const { out, calls } = await run(WEEK);
    expect(calls.map((c) => c.url)).toEqual(["https://www.osalling.dk/dagskalender", `https://www.osalling.dk/s/${FILE}`, CDN, "https://www.osalling.dk/new-page-1", "https://www.osalling.dk/abent-tempel-bogcafe"]);
    for (const c of calls) expect(new Headers(c.headers as any).get("user-agent")).toBe("hvaskerder (+https://github.com/hoaj/hvaskerder)");
    expect(out).toMatchObject({ complete: true, unreadable: 0 });
    expect(out.events[0]).toEqual({
      id: "2031-01-06:19:00",
      title: "Mandagsmeditation",
      date: "2031-01-06",
      time: "19:00",
      endTime: "20:30",
      venue: "Øsal Ling",
      address: "Fredensgade 39C, 8000 Aarhus C",
      area: "aarhus",
      priceDKK: 40,
      free: false,
      priceText: "40 kr.",
      cancelled: false,
      url: "https://www.osalling.dk/dagskalender",
      ticketUrl: null,
      description: "3 perioder på hver 20 min.\nDeltagergebyr: 40 kr. og gratis for støttemedlemmer.",
    });
    // the festival, the general meeting and the recovery fellowship are left out; a page that is gone costs its text alone
    expect(out.events.slice(1).map((e: any) => [e.date, e.time, e.endTime, e.title, e.description])).toEqual([
      ["2031-01-10", "15:00", "18:00", "Åbent tempel & bogcafé", null],
      ["2031-01-10", "19:00", "21:00", "Undervisning (Lo Djong) m. Ven. Planted", null],
      ["2031-01-12", "18:00", null, "Film", null],
    ]);
  });

  test("a date outside the programme, hours that cannot be read and a cut list are not complete", async () => {
    expect((await run({ from: "2031-06-30", to: "2031-07-01" })).out).toMatchObject({ events: [], complete: false });
    expect((await run({ from: "2031-06-30" })).out).toMatchObject({ events: [], complete: true });
    expect((await run(WEEK, pdf(words({ "2031-01-07": ["kl. aften: Planted"] })))).out).toMatchObject({ complete: false, unreadable: 1 });
    expect((await run({ ...WEEK, limit: 1 })).out).toMatchObject({ complete: false, events: [{}] });
  });

  test("another file, another file host and a page with no programme are Drift", async () => {
    expect((await failure(run(WEEK, "<html></html>"))).kind).toBe("drift");
    // a day on the wrong weekday: nothing in the file is trusted
    expect((await failure(run(WEEK, pdf([...words(NOTES)].map((w, i) => (i === 0 ? "2032" : w)))))).kind).toBe("drift");
    expect((await failure(run(WEEK, undefined, "https://example.com/x.pdf"))).kind).toBe("drift");
    expect((await failure(run(WEEK, undefined, undefined, '<a href="/s/Planted-poster.pdf">x</a>'))).kind).toBe("drift");
  });
});

test("the programme is every day of its half-year, or nothing", () => {
  const all = words(NOTES);
  expect(daysOf(wordsOf(pdf(all)))).toHaveLength(181);
  expect(daysOf(all.filter((w) => w !== "Januar"))).toHaveLength(181);
  expect(daysOf(all.map((w) => (w === "Marts" ? "April" : w)))).toBeNull();
  expect(daysOf(all.slice(0, -40))).toBeNull();
  expect(daysOf(all.slice(1))).toBeNull();
});

test("the programme's links, and the evening's words", () => {
  expect(programmesOf([`/s/${FILE}`, `https://www.osalling.dk/s/${FILE}`, "/s/Planted-poster.pdf", "https://example.com/s/kalender.pdf", "/s/kalender-2-halv%C3%A5r.pdf"])).toEqual([FILE, "kalender-2-halvår.pdf"]);
  expect(rowsOf({ date: "2031-01-05", lines: ["Nytårsdag", "kl. 11 - 16:'Absolut' (AFLYST)", "m. Planted"] }).rows).toMatchObject([{ title: "'Absolut' (AFLYST) m. Planted", cancelled: true }]);
  // the word before the hours is the entry's own, not the one's before it
  expect(rowsOf({ date: "2031-01-10", lines: ["kl. 15 - 18: Åbent tempel", "AFLYST: kl. 19 - 21: Planted"] }).rows).toMatchObject([{ title: "Åbent tempel", cancelled: false }, { title: "Planted", time: "19:00", cancelled: true }]);
  expect(aboutOf(["Heading", "Hver fredag kl. 16 – 18", "Kom som ny", ...FOOT])).toEqual({ description: "Kom som ny", priceDKK: null, free: null, priceText: null });
});
