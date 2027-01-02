import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { dayOf, mended, timing } from "../src/lib/events";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => (home = tempHome()));
afterEach(() => home.cleanup());
const real = { ...timing };
beforeAll(() => void (timing.pauseMs = 0));
afterAll(() => void Object.assign(timing, real));

// The programme names no year, so a period of the tests is one a month from now.
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
const D = inDays(30);
const ddmm = (day: string) => `${day.slice(8)}-${day.slice(5, 7)}`;

type M = { slug?: string; day?: string; time?: string; home?: string; away?: string; when?: string };
const slugOf = (m: M) => m.slug ?? "asv-elite-planted-2029-01-01";
/** A programme as the site draws it. */
const programme = (league: string, matches: M[], clubs = ["Amager Volley", "ASV Elite", "Planted VK"]) => `<!doctype html><html><body>
<select onchange="x"><option selected value="?status=kommende">Alle klubber</option>${clubs.map((c, i) => `<option value="?status=kommende&#038;club_id=${i}">${c}</option>`).join("")}</select>
<table width="100%" class="kampprogram"><tr><td colspan="3">Volleyligaen ${league} 2026/2027</td></tr>
${matches.map((m) => `<tr class="match" onclick="window.location.href='https://volleyligaen.dk/kampe/${slugOf(m)}/'"><td class="date">
  <span class="date_full">${m.when ?? `${ddmm(m.day ?? D)} ${m.time ?? "14:30"}`}</span><span class="date_short">x</span></td>
  <td><div><div class="logo_link"><img src="x"></div><div class="name_link">${m.home ?? "ASV Elite"}</div></div><div><div class="logo_link"></div><div class="name_link">${m.away ?? "Planted VK"}</div></div></td>
  <td class="score"><div></div></td></tr>`).join("\n")}</table></body></html>`;
const HALL = "<span>Planted Hal</span><br>Stadion Alle 70<br />\n8000 Århus C<br />\nDanmark";
/** A match's page as the site draws it. */
const page = ({ day = D, time = "14:30", hall = HALL, number = "149287", start }: { day?: string; time?: string; hall?: string; number?: string; start?: string } = {}) => `<!doctype html><html><body><h1>ASV Elite - Planted VK</h1>
<div class="info-box">${[
  ["Liga:", "Volleyligaen Herrer"], ["Række:", "Volleyligaen Herrer 2026/2027"], ["Tidspunkt:", start ?? `${day.slice(8)}/${day.slice(5, 7)}-${day.slice(0, 4)} kl. ${time}`],
  ["Spillested:", hall], ["Dommere:", "Planted Person<br>Another Person"], ["Kampnummer:", number],
].map(([l, v]) => `<div>\n<p class="p1">${l}</p>\n<p class="p2">${v}</p></div>`).join("")}</div></body></html>`;
const html = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=UTF-8" } });

/** The site: each league's programme, and each match's page by its slug (a number: that status; default `page()`). */
const run = async (leagues: { herrer?: string; kvinder?: string }, args: Record<string, unknown>, pages: Record<string, string | number> = {}) => {
  const f = fakeFetch((c: { url: string }) => {
    const parts = new URL(c.url).pathname.split("/").filter(Boolean);
    if (parts[0] !== "kampe") return html(leagues[parts[0] as "herrer"] ?? programme(parts[0]!, []));
    const own = pages[parts[1]!] ?? page();
    return typeof own === "number" ? html("<!doctype html><html></html>", own) : html(own);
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
const PERIOD = { from: inDays(20), to: inDays(40), city: "aarhus" };

describe("event list", () => {
  test("a home match, its hall from its own page; the men's and the women's programme", async () => {
    const { out, calls } = await run({ herrer: programme("Herrer", [{}]), kvinder: programme("Kvinder", [{ slug: "w", time: "16:30", away: "BrÃ¸ndby VK" }]) }, PERIOD, { w: page({ time: "16:30", number: "2" }) });
    expect(calls.map((c) => c.url)).toEqual([
      "https://volleyligaen.dk/herrer/kampe/?status=kommende", "https://volleyligaen.dk/kvinder/kampe/?status=kommende",
      "https://volleyligaen.dk/kampe/asv-elite-planted-2029-01-01/", "https://volleyligaen.dk/kampe/w/",
    ]);
    for (const c of calls) expect(c.headers["user-agent"]).toStartWith("hvaskerder ");
    expect(out).toMatchObject({ complete: true, unreadable: 0, elsewhere: [] });
    expect(out.events).toEqual([
      {
        id: "149287", title: "ASV Elite – Planted VK (herrer)", date: D, time: "14:30", endTime: null, venue: "Planted Hal", address: "Stadion Allé 70, 8000 Aarhus C", area: "aarhus",
        priceDKK: null, free: null, priceText: null, soldOut: null, cancelled: false, url: "https://volleyligaen.dk/kampe/asv-elite-planted-2029-01-01/", ticketUrl: null,
        description: "Volleyball for mænd: Volleyligaen Herrer 2026/2027",
      },
      expect.objectContaining({ id: "2", title: "ASV Elite – Brøndby VK (kvinder)", time: "16:30" }),
    ]);
    expect(JSON.stringify(out)).not.toContain("Planted Person");
  });

  test("Copenhagen is Amager's men; only home matches in the period are asked for", async () => {
    const matches = [{ slug: "a", home: "Amager Volley" }, { slug: "b", away: "Amager Volley" }, { slug: "c", home: "Planted VK", away: "ASV Elite" }, { slug: "d", home: "Amager Volley", day: inDays(50) }];
    const { out, calls } = await run({ herrer: programme("Herrer", matches) }, { ...PERIOD, city: "kbh" }, { a: page({ hall: "Sundby<br>Englandsvej 61<br>2300 København S<br>Danmark" }) });
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual(["/herrer/kampe/", "/kampe/a/"]);
    expect(out.events).toMatchObject([{ title: "Amager Volley – Planted VK (herrer)", venue: "Sundby", address: "Englandsvej 61, 2300 København S", area: "kbh" }]);
  });

  test("a match without a day (the first second of 1970) is on no day, New Year's Day neither, and its page is not asked for", async () => {
    const { out, calls } = await run({ herrer: programme("Herrer", [{ when: "01-01 00:00" }]) }, { ...PERIOD, from: inDays(1), to: inDays(400) });
    expect(calls).toHaveLength(2);
    expect(out).toMatchObject({ events: [], complete: true, unreadable: 0 });
    // the programme has a day and the page has lost it
    expect((await run({ herrer: programme("Herrer", [{}]) }, PERIOD, { [slugOf({})]: page({ start: "01/01-1970 kl. 00:00" }) })).out).toMatchObject({ events: [], complete: true });
  });

  test("a row without a day that has lost a team to a PHP warning of the site's is passed over; one with a day is Drift", async () => {
    // as the site drew a postponed match on 2027-01-02: the home team's class takes in the warning, and its name is gone
    const broken = (m: M) => programme("Kvinder", [m, { slug: "ok" }]).replace('<div class="name_link">Gone VK</div>', '<div class="name_link<br />\n<b>Warning</b>:  Attempt to read property &#8220;ID&#8221; on null in <b>/x/schedule.php</b> on line <b>334</b><br />\n winner&#8221;><br />\n</div>');
    expect((await run({ kvinder: broken({ when: "01-01 00:00", home: "Gone VK" }) }, PERIOD)).out).toMatchObject({ events: [{ date: D }], complete: true, unreadable: 0 });
    expect((await failure(run({ kvinder: broken({ home: "Gone VK" }) }, PERIOD))).kind).toBe("drift");
  });

  test("the page's day and hour are the match's: moved out of the period, or without an hour", async () => {
    expect((await run({ herrer: programme("Herrer", [{}]) }, PERIOD, { [slugOf({})]: page({ day: inDays(60) }) })).out.events).toEqual([]);
    expect((await run({ herrer: programme("Herrer", [{}]) }, PERIOD, { [slugOf({})]: page({ time: "00:00" }) })).out.events).toMatchObject([{ date: D, time: null }]);
  });

  test("a home match in a hall outside the city is left out and named; the period is still complete", async () => {
    const { out } = await run({ herrer: programme("Herrer", [{}]) }, PERIOD, { [slugOf({})]: page({ hall: "Another Hal<br>Vej 1<br>7100 Vejle<br>Danmark" }) });
    expect(out).toMatchObject({ events: [], complete: true, unreadable: 0, elsewhere: [`${D} ASV Elite – Planted VK`] });
  });

  test("not complete: a hall or a start that cannot be read, a page that is gone, the limit, and a period with today in it", async () => {
    const two = programme("Herrer", [{ slug: "a" }, { slug: "b" }]);
    for (const bad of [page({ hall: "Tid og sted følger" }), page({ start: "Følger" }), 404]) {
      expect((await run({ herrer: two }, PERIOD, { a: bad })).out).toMatchObject({ events: [{ date: D }], unreadable: 1, complete: false });
    }
    expect((await run({ herrer: programme("Herrer", [{ when: "Følger" }]) }, PERIOD)).out).toMatchObject({ events: [], unreadable: 1, complete: false });
    expect((await run({ herrer: two }, { ...PERIOD, limit: 1 })).out).toMatchObject({ events: [{ date: D }], complete: false });
    expect((await run({ herrer: two }, { to: PERIOD.to, city: "aarhus" })).out).toMatchObject({ unreadable: 0, complete: false });
  });

  test("Drift: no page of a match can be read, a page of another shape, no programme, and a club the league no longer names", async () => {
    const one = programme("Herrer", [{}]);
    for (const own of [404, "<!doctype html><html><body><h1>ASV Elite</h1></body></html>"]) expect((await failure(run({ herrer: one }, PERIOD, { [slugOf({})]: own }))).kind).toBe("drift");
    expect((await failure(run({ herrer: "<!doctype html><html><body><p>Kampe</p></body></html>" }, PERIOD))).kind).toBe("drift");
    expect((await failure(run({ herrer: programme("Herrer", [{ home: "ASV Volley" }], ["Amager Volley", "ASV Volley"]) }, PERIOD))).kind).toBe("drift");
    expect((await failure(run({ herrer: one.replace('class="match"', 'class="kamp"') }, PERIOD))).kind).toBe("drift");
    // between two seasons the programme is empty, and names whatever clubs it likes
    expect((await run({ herrer: programme("Herrer", [], []) }, PERIOD)).out).toMatchObject({ events: [], complete: true });
  });

  test("bad input fails before any request", async () => {
    expect((eventList.args as any).safeParse({ from: "2030-02-30" }).success).toBe(false);
    expect((eventList.args as any).safeParse({ city: "svendborg" }).success).toBe(false);
    expect((await failure(run({}, { from: "2030-01-02", to: "2030-01-01" }))).kind).toBe("input");
  });
});

test("helpers", () => {
  expect(["09-01 14:30", "28-12 19:00", "20-11 19:00", "01-10 19:00", "01-01 00:00", "01-01 15:00", "31-02 15:00", "9. januar"].map((w) => dayOf(w, "2026-12-27"))).toEqual([
    "2027-01-09", "2026-12-28", "2026-11-20", "2027-10-01", "none", "2027-01-01", null, null,
  ]);
  expect(dayOf("29-12 19:00", "2027-01-02")).toBe("2026-12-29");
  expect(["BrÃ¸ndby VK", "Team KÃ¸ge", "VK VestsjÃ¦lland", "Ã…rhus", "Brøndby VK"].map(mended)).toEqual(["Brøndby VK", "Team Køge", "VK Vestsjælland", "Århus", "Brøndby VK"]);
});
