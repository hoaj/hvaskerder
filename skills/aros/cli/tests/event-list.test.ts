import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { forMembers, hoursOf, priceOf, statusOf, timing } from "../src/lib/events";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => (home = tempHome()));
afterEach(() => home.cleanup());
const real = { ...timing };
beforeAll(() => void (timing.pauseMs = 0));
afterAll(() => void Object.assign(timing, real));

const D = "2030-12-18";
const PERIOD = { from: "2030-12-16", to: "2030-12-22" };

type E = { slug?: string; date?: string; time?: string | null; title?: string; description?: string; labels?: string[]; url?: string };
// An entry of the calendar's answer, as captured.
const entry = (e: E) => ({
  date: `${e.date ?? D}T00:00:00.0000000`, dateLabel: "Onsdag 18. december", categoryLabels: e.labels ?? ["Rundvisning"], timeLabel: e.time === undefined ? "Kl. 15:00 - 15:45" : e.time,
  title: e.title ?? "Planted Tour", description: e.description ?? "A planted sentence.", url: e.url ?? `/kalender/${e.slug ?? "planted-tour-181230"}/`, linkTitle: "Read more", image: { url: "/media/x.jpg" },
});
// The markup of an event's page: the columns with the time, place and price, then the text in modules.
const page = (o: { price?: string; room?: string; ticket?: string; texts?: string[] } = {}) => {
  const column = (label: string, value?: string) => (value ? `<div class="hero__info-column spacing"><p class="h4">${label}</p><p class="h3">${value}</p></div>` : "");
  return `<!doctype html><html><body><header><div class="rte">Menu</div></header><main class="main-content" id="main"><section class="hero --event"><p class="h4">18.12.2030 Kl. 15.00 - 15.45</p><h1>Planted Tour</h1>
    <div class="hero__info p-default"><div class="hero__info-column --time spacing"><p class="h4">Tidspunkt</p><p class="h3">18.12.2030 Kl. 15.00 - 15.45</p></div>${column("Placering", o.room ?? "Niv. 4")}${column("Pris", o.price)}
    ${o.ticket ? `<div class="hero__info-column --cta spacing"><a href="${o.ticket}" class="btn --secondary">Køb billet</a></div>` : ""}</div></section>
    ${(o.texts ?? ["<p>More of the <em>text</em>.</p><p>A second line.</p>"]).map((t) => `<div class="page-module-group__module"><div class="text-standard rte">${t}</div></div>`).join("")}</main></body></html>`;
};
const TOUR = "25 kr. med årskort / 50 kr. uden årskort. Ex. entré til museet.";

/** Answers the calendar's search with `events`, and each event's page with `pages[slug]` (default: a tour's). */
const run = async (events: unknown[], args: Record<string, unknown> = PERIOD, pages: Record<string, string | number> = {}) => {
  const f = fakeFetch((req) => {
    if (req.method === "POST") return Response.json({ events, exhibitions: [], availableEventTypes: [] });
    const own = pages[new URL(req.url).pathname.split("/")[2]!] ?? page({ price: TOUR });
    const type = { "content-type": "text/html; charset=utf-8" };
    return typeof own === "number" ? new Response("<!doctype html><html></html>", { status: own, headers: type }) : new Response(own, { headers: type });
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

describe("event list", () => {
  test("reads a showing into a row: the calendar's search, then the event's page, saying what it is", async () => {
    const { out, calls } = await run([entry({ title: "UDSOLGT · Planted  Tour " })], PERIOD, { "planted-tour-181230": page({ price: TOUR, ticket: "https://tickets.example/tour" }) });
    expect(calls.map((c) => [c.method, c.url, c.body])).toEqual([
      ["POST", "https://www.aros.dk/api/events", { culture: "da-DK", categoryIds: [], startDate: "2030-12-16", endDate: "2030-12-22" }],
      ["GET", "https://www.aros.dk/kalender/planted-tour-181230/", undefined],
    ]);
    expect(calls.every((c) => c.headers["user-agent"]!.startsWith("hvaskerder "))).toBe(true);
    expect(out).toMatchObject({ total: 1, complete: true, unreadable: 0 });
    expect(out.events).toEqual([
      {
        id: "planted-tour-181230",
        title: "Planted Tour",
        soldOut: true,
        cancelled: false,
        date: D,
        time: "15:00",
        endTime: "15:45",
        categories: ["Rundvisning"],
        venue: "ARoS",
        address: "Aros Allé 2, 8000 Aarhus C",
        area: "aarhus",
        room: "Niv. 4",
        priceDKK: 50,
        free: false,
        priceText: TOUR,
        ageFrom: null,
        url: "https://www.aros.dk/kalender/planted-tour-181230/",
        ticketUrl: "https://tickets.example/tour",
        description: "A planted sentence.\nMore of the text.\nA second line.",
      },
    ]);
  });

  test("soonest first, one page for all showings of an event, whose ticket link is only its own showing's", async () => {
    const events = [
      entry({ slug: "vr-2", date: "2030-12-19", time: "Kl. 18:00 - 18:30", title: "Planted VR" }),
      entry({ slug: "vr-1", date: "2030-12-19", time: "Kl. 17:00 - 17:30", title: "UDSOLGT · Planted VR" }),
      entry({ slug: "tour", time: null }),
    ];
    const { out, calls } = await run(events, PERIOD, { "vr-1": page({ price: "75 kr. uden årskort", ticket: "https://tickets.example/vr" }) });
    expect(calls.slice(1).map((c) => new URL(c.url).pathname)).toEqual(["/kalender/tour/", "/kalender/vr-1/"]);
    expect(out.events.map((e: any) => [e.id, e.time, e.priceDKK, e.soldOut, e.ticketUrl])).toEqual([
      ["tour", null, 50, null, null],
      ["vr-1", "17:00", 75, true, "https://tickets.example/vr"],
      ["vr-2", "18:00", 75, null, null],
    ]);
  });

  test("the text without the calendar's sentence when it begins with it; the age it gives; a page without a price", async () => {
    const text = (texts: string[]) => run([entry({})], PERIOD, { "planted-tour-181230": page({ texts }) }).then(({ out }) => out.events[0]);
    expect(await text(["<p>A planted sentence. And more.</p>"])).toMatchObject({ description: "A planted sentence. And more.", priceDKK: null, free: null, priceText: null });
    expect((await text(["<p>Vi anbefaler en aldersgrænse på 13 år.</p>"])).ageFrom).toBe(13);
    expect((await text(["<p>Vi anbefaler arrangementet til børn over 5 år.</p>"])).ageFrom).toBe(5);
    expect((await text(["<p>Alle under 18 år har gratis entré. Et rum for børn i alderen 2-6 år.</p>"])).ageFrom).toBeNull();
  });

  test("left out: what only members can come to, and a cancelled one without --include-cancelled", async () => {
    const events = [
      entry({ slug: "pass", title: "For the pass", labels: ["For dig med årskort"] }),
      entry({ slug: "both", title: "For both", labels: ["For dig med årskort"] }),
      entry({ slug: "off", title: "AFLYST · Planted Workshop" }),
    ];
    const pages = { pass: page({ price: "Gratis for medlemmer, men kræver tilmelding" }), both: page({ price: "175kr. med årskort / 275kr. uden årskort." }) };
    const { out, calls } = await run(events, PERIOD, pages);
    expect(out).toMatchObject({ total: 1, complete: true, events: [{ id: "both", priceDKK: 275 }] });
    expect(calls).toHaveLength(3);
    expect((await run(events, { ...PERIOD, includeCancelled: true }, pages)).out.events.map((e: any) => [e.title, e.cancelled])).toEqual([["For both", false], ["Planted Workshop", true]]);
  });

  test("complete with today in the period and with nothing on; not with an unreadable entry or page, the limit, or no time left", async () => {
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
    expect((await run([entry({ date: today })], {})).out).toMatchObject({ total: 1, complete: true });
    expect((await run([])).out).toMatchObject({ events: [], complete: true });
    expect((await run([entry({}), entry({ url: "https://elsewhere.example/" })])).out).toMatchObject({ total: 1, unreadable: 1, complete: false });
    expect((await run([entry({}), entry({ slug: "gone", title: "Gone" })], PERIOD, { gone: 404 })).out).toMatchObject({ total: 1, unreadable: 1, complete: false });
    const cut = (await run([entry({}), entry({ slug: "b" })], { ...PERIOD, limit: 1 })).out;
    expect([cut.total, cut.events.length, cut.complete]).toEqual([2, 1, false]);
    timing.maxMs = 0;
    expect((await run([entry({})])).out).toMatchObject({ total: 0, unreadable: 0, complete: false });
    timing.maxMs = real.maxMs;
  });

  test("a calendar or pages of another shape are Drift", async () => {
    expect((await failure(run([entry({ title: "" }), entry({ date: "18. dec" })]))).kind).toBe("drift");
    expect((await failure(run([entry({})], PERIOD, { "planted-tour-181230": "<!doctype html><html><body><main><p>New design</p></main></body></html>" }))).kind).toBe("drift");
  });

  test("bad input fails before any request", async () => {
    expect((eventList.args as any).safeParse({ from: "2030-02-30" }).success).toBe(false);
    expect((await failure(run([entry({})], { from: "2030-12-02", to: "2030-12-01" }))).kind).toBe("input");
  });
});

test("the price as the museum writes it: the highest, without the annual pass", () => {
  const amounts: [string, number][] = [
    ["200 kr. / Medlemspris: 40 kr. Husk at logge på", 200], ["Uden årskort: 145 kr. ex. entré til museet / 110 kr. for dig med årskort", 145], ["Med årskort: kr. 25 / Uden årskort: kr. 50 ex. entré til museet", 50],
    ["100 kr. ARoS30 får 50 % rabat. Login på Mit ARoS.", 100], ["175kr. med årskort / 275kr. uden årskort.", 275], ["1.200 kr.", 1200],
  ];
  for (const [text, priceDKK] of amounts) expect(priceOf(text)).toEqual({ priceDKK, free: false, priceText: text });
  expect(priceOf("Arrangementet er gratis, men kræver tilmelding.")).toMatchObject({ priceDKK: 0, free: true });
  for (const text of ["Gratis med årskort eller efter betalt entré.", "Gratis + entré til museet."]) expect(priceOf(text)).toEqual({ priceDKK: null, free: null, priceText: text });
  for (const text of ["Fredag den 22. januar", null]) expect(priceOf(text)).toEqual({ priceDKK: null, free: null, priceText: null });
});

test("only for members", () => {
  const pass = ["For dig med årskort"];
  expect([forMembers(pass, "Gratis med årskort"), forMembers(pass, null), forMembers([], "Gratis for medlemmer")]).toEqual([true, true, true]);
  expect([forMembers(pass, "150kr. med årskort / 250kr. uden årskort."), forMembers([], "Gratis med årskort eller efter betalt entré"), forMembers([], TOUR), forMembers([], null)]).toEqual([false, false, false, false]);
});

test("the status before a title, and the hours", () => {
  expect(statusOf("UDSOLGT· Planted")).toEqual({ title: "Planted", soldOut: true, cancelled: false });
  expect(statusOf("UDSKUDT: Planted")).toEqual({ title: "Planted", soldOut: null, cancelled: true });
  expect(statusOf("Planted · Udsolgt hus")).toEqual({ title: "Planted · Udsolgt hus", soldOut: null, cancelled: false });
  expect([hoursOf("Kl. 9:00 - 16:00"), hoursOf("Kl. 19:00"), hoursOf("Hele dagen"), hoursOf(null)]).toEqual([
    { time: "09:00", endTime: "16:00" }, { time: "19:00", endTime: null }, { time: null, endTime: null }, { time: null, endTime: null },
  ]);
});
