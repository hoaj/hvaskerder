import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { ageIn, dayOf, priceIn, readCalendar, spanOf } from "../src/lib/calendar";
import { dateOf, hoursOf, moreQuery, priceOf } from "../src/lib/events";
import listCalendar from "../src/operations/listCalendar";
import listHolds from "../src/operations/listHolds";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => (home = tempHome()));
afterEach(() => home.cleanup());

const UA = "hvaskerder (+https://github.com/hoaj/hvaskerder)";
const LIST = "https://dgi-byen.halbooking.dk/newlook/proc_liste.asp";
const CALENDAR = "https://www.dgibyen.dk/da/dgi-byens-kalender";
const MORE = "proc_liste.asp?liste=liste1&amp;dato=02-01-2031&amp;forrigetype=230&amp;seson=0&amp;scroll=0";

type H = { id?: number | string; title?: string; date?: string; hours?: string; place?: string; who?: string | null; status?: string; price?: string | null };
// One hold as the list draws it: three times, the narrow box with every value.
const hold = (h: H = {}) => {
  const title = h.title ?? "Saunagus 60 min.";
  const lines = [
    `<span class='strong'>${title}</span>`,
    `<i title='Dato' class='fa fa-calendar'></i>${h.date ?? "Søn 22. dec 2030"}`,
    `<i title='Tidspunkt' class='fa fa-clock-o'></i>${h.hours ?? "14:45 - 15:45"}`,
    `<i class='fa fa-map-marker'></i>${h.place ?? "Vandkulturhuset: Saunahuset"}`,
    ...(h.who === null ? [] : [`<i title='Instruktør' class='fa fa-user'></i>${h.who ?? "Planted Gusmester"}`]),
    `<i title='Ledige' class='fa fa-square'></i>${h.status ?? "+9 ledige pladser"}`,
    ...(h.price === null ? [] : [`<i title='Pris' class='fa fa-info-circle'></i>DKK  ${h.price ?? "200,00"} `]),
  ];
  const id = typeof h.id === "string" ? h.id : `item${h.id ?? 70001}`;
  return `<tr class='infinite-item' id='${id}'>
<td class='liste_wide min992'><span class='strong'>${title}</span><br/>${h.date ?? "Søn 22. dec 2030"}</td>
<td class='liste_medium min640 nofloat'><div><span class='strong'>${title}</span></div></td>
<td class='liste_narrow'><table><tr><td><div class='hold'>
<div class='holdinfo'>${lines.join("<br>")}</div>
</div></td><td><div class='holdknapper'><a href='#!'>Vis mere</a></div></td></tr></table></td>
</tr>`;
};
const page = (holds: string[], more: string | null = null) =>
  `<!DOCTYPE html><html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"></head><body>
<table class='table liste'><tbody class='infinite-container waypoint'><tr class='infinite-item row-divider'><td colspan='5'><span class='white strong'>Søndag 22. december 2030</span></td></tr>
${holds.join("\n")}</tbody></table>${more ? `<a class='infinite-more-link hidden-print' href='${more}'></a>` : ""}</body></html>`;

type E = { id?: string; slug?: string; tag?: string; group?: string; prices?: Record<string, unknown>[]; link?: { url?: string; title?: string }[]; text?: string } & Record<string, unknown>;
// One event as the calendar's data holds it.
const event = ({ id = "e1", slug = "planted-aften", tag = "Event", group = "Voksne", prices = [{ label: "pr. deltager", price: "110" }], link = [{ url: "https://dgi-byen.halbooking.dk/proc_formular.asp?formular=1" }], text = "<p>Planted &amp; tekst.</p>", ...over }: E = {}) => ({
  contentType: "eventDetailsPage",
  route: { path: `/da/dgi-byens-kalender/${slug}`, queryString: null },
  id,
  properties: {
    title: "Planted Aften ", dateText: "20. december", sortingDate: "2030-12-20T00:00:00", displayDate: "2030-12-20T00:00:00", timeSpan: "18:40-20:30",
    subjectTag: [{ contentType: "subjectTag", name: tag }], targetGroup: [{ contentType: "targetGroupTag", name: group }],
    prices: { items: prices.map((p) => ({ content: { contentType: "priceItem", properties: { prefix: null, text: null, minPrice: null, maxPrice: null, description: null, ...p } }, settings: null })) },
    link, locationName: "DGI Byen, Vandkulturhuset", locationStreet: "Tietgensgade 65", locationPostalCode: "1704", locationCity: "København V",
    description: "Planted kort tekst.", text: { markup: text, blocks: [] }, ...over,
  },
});
/** The calendar's page: Next.js scripts whose joined text holds the events by month, cut in the middle of a word; `chunks` are its long texts. */
const calendar = (events: unknown[], chunks = "") => {
  const months: Record<string, unknown[]> = {};
  for (const e of events as { properties: { sortingDate: string } }[]) (months[`${e.properties.sortingDate.slice(0, 7)}-01T00:00:00.000Z`] ??= []).push(e);
  const flight = `1:"$Sreact.fragment"\n${chunks}3e:[["$","div",null,{"children":["$L40"]}],["$","$L42",null,{"title":"DGI Byens kalender","events":${JSON.stringify(months)},"locale":"da-DK"}],"$undefined"]\n40:["$","div",null,{}]\n`;
  const at = flight.indexOf("Planted") + 3;
  const push = (part: string) => `<script>self.__next_f.push(${JSON.stringify([1, part]).replace(/</g, "\\u003c")})</script>`;
  return `<!DOCTYPE html><html><head><script>self.__next_f=self.__next_f||[]</script></head><body><ul></ul>${push(flight.slice(0, at))}${push(flight.slice(at))}</body></html>`;
};

const html = (body: string) => new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } });
/** The two hosts: the booking list's pages in the order they are asked for (`calls`), and the calendar's one page (`own`). */
const run = async (pages: string[] | string, args: Record<string, unknown>, events: string | Response = calendar([])) => {
  const list = [pages].flat();
  const f = fakeFetch((r) => (r.url === CALENDAR ? (typeof events === "string" ? html(events) : events.clone()) : html(list.shift()!)));
  const c = new Client(site, makeDeps(f.fetch, home.dir).deps, { confirm: false });
  const out = (await eventList.run((eventList.args as any).parse(args), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} })) as any;
  return { out, calls: f.calls.filter((c) => c.url !== CALENDAR), own: f.calls.filter((c) => c.url === CALENDAR) };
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
const PERIOD = { from: "2030-12-01", to: "2030-12-31" };

describe("event list", () => {
  test("reads a saunagus into a row with one request for the category's list, with the honest user-agent and no cookie", async () => {
    const { out, calls } = await run(page([hold()]), PERIOD);
    expect(calls.map((c) => [c.method, c.url])).toEqual([["GET", `${LIST}?kategori=508`]]);
    expect(calls[0]!.headers["user-agent"]).toBe(UA);
    expect(calls[0]!.headers.cookie).toBeUndefined();
    expect(out).toMatchObject({ total: 1, complete: true, unreadable: 0 });
    expect(out.events).toEqual([
      {
        id: "70001",
        title: "Saunagus 60 min.",
        date: "2030-12-22",
        time: "14:45",
        endTime: "15:45",
        venue: "DGI Byen",
        address: "Tietgensgade 65, 1704 København V",
        area: "kbh",
        priceDKK: 200,
        free: false,
        priceText: "200 kr. inkl. adgang til Vandkulturhuset",
        soldOut: null,
        cancelled: false,
        url: "https://dgi-byen.halbooking.dk/newlook/proc_vishold.asp?hold=70001",
        ticketUrl: "https://dgi-byen.halbooking.dk/newlook/proc_vishold.asp?hold=70001",
        description: "Vandkulturhuset: Saunahuset. Gusmester: Planted Gusmester",
      },
    ]);
  });

  test("two holds on one day are two rows, soonest first, only the period's", async () => {
    const body = page([hold({ id: 2, hours: "16:30 - 17:10" }), hold({ id: 1 }), hold({ id: 3, date: "Man 23. dec 2030" }), hold({ id: 4, date: "Tor 2. jan 2031" })]);
    const { out } = await run(body, PERIOD);
    expect(out.events.map((e: any) => [e.id, e.date, e.time, e.endTime])).toEqual([
      ["1", "2030-12-22", "14:45", "15:45"],
      ["2", "2030-12-22", "16:30", "17:10"],
      ["3", "2030-12-23", "14:45", "15:45"],
    ]);
  });

  test("a hold with no gusmester and no sign-up needed (Copenhagen Yoga - Saunagus) has no gusmester in its description", async () => {
    const { out } = await run(page([hold({ title: "Copenhagen Yoga - Saunagus", who: null, status: "Tilmelding ikke nødvendig" })]), PERIOD);
    expect(out.events).toMatchObject([{ title: "Copenhagen Yoga - Saunagus", priceDKK: 200, soldOut: null, description: "Vandkulturhuset: Saunahuset" }]);
  });

  test("a full class is sold out with the price of its length; an event's price is the one shown; a cancelled one only with --include-cancelled", async () => {
    const body = page([
      hold({ id: 1, title: "Saunagus 80 min.", status: "Optaget, også på venteliste", price: null }),
      hold({ id: 2, title: "Nytårs Saunagus - Planted", price: "279,00" }),
      hold({ id: 3, title: "Planted gus", status: "Optaget - 1 på venteliste", price: null, who: null }),
      hold({ id: 4, title: "Saunagus 40 min. - AFLYST" }),
    ]);
    const { out } = await run(body, PERIOD);
    expect(out.events.map((e: any) => [e.id, e.priceDKK, e.free, e.soldOut, e.description])).toEqual([
      ["1", 250, false, true, "Vandkulturhuset: Saunahuset. Gusmester: Planted Gusmester"],
      ["2", 279, false, null, "Vandkulturhuset: Saunahuset. Gusmester: Planted Gusmester"],
      ["3", null, null, true, "Vandkulturhuset: Saunahuset"],
    ]);
    expect((await run(body, { ...PERIOD, includeCancelled: true })).out.events[3]).toMatchObject({ id: "4", cancelled: true });
  });

  test("a hold only for members is left out", async () => {
    const { out } = await run(page([hold({ id: 1 }), hold({ id: 2, title: "Saunagus - kun for medlemmer" }), hold({ id: 3, status: "Kræver medlemskab" })]), PERIOD);
    expect(out.events.map((e: any) => e.id)).toEqual(["1"]);
    expect(out).toMatchObject({ total: 1, complete: true });
  });

  test("the next page is the link's query with the category again, read only while the period goes on", async () => {
    const pages = [page([hold({ id: 1, date: "Tor 2. jan 2031" })], MORE), page([hold({ id: 1, date: "Tor 2. jan 2031" }), hold({ id: 2, date: "Fre 3. jan 2031" })])];
    const { out, calls } = await run(pages, { from: "2031-01-01", to: "2031-01-03" });
    expect(calls.map((c) => c.url)).toEqual([`${LIST}?kategori=508`, `${LIST}?kategori=508&liste=liste1&dato=02-01-2031&forrigetype=230&seson=0&scroll=0`]);
    expect(out).toMatchObject({ total: 2, complete: true });
    // a page that ends after the period needs no next one
    expect((await run([page([hold({ id: 1, date: "Tor 2. jan 2031" }), hold({ id: 3, date: "Lør 4. jan 2031" })], MORE)], { from: "2031-01-01", to: "2031-01-03" })).calls).toHaveLength(1);
  });

  test("--query searches the title, the place and the gusmester", async () => {
    const body = page([hold({ id: 1, who: "Anna Planted" }), hold({ id: 2, title: "Nytårs Saunagus" })]);
    expect((await run(body, { ...PERIOD, query: "anna" })).out.events.map((e: any) => e.id)).toEqual(["1"]);
    expect((await run(body, { ...PERIOD, query: "NYTÅRS" })).out.events.map((e: any) => e.id)).toEqual(["2"]);
  });

  test("not complete: a hold of the period that cannot be read, the limit, a period with today in it, paging that stopped", async () => {
    expect((await run(page([hold({ id: 1 }), hold({ id: 2, hours: "Snart" })]), PERIOD)).out).toMatchObject({ total: 1, unreadable: 1, complete: false });
    expect((await run(page([hold({ id: 1 }), hold({ id: "x", date: "Man 23. dec 2030" })]), PERIOD)).out).toMatchObject({ unreadable: 1, complete: false });
    expect((await run(page([hold({ id: 1 }), hold({ id: 2, hours: "Snart", date: "Tor 2. jan 2031" })]), PERIOD)).out).toMatchObject({ unreadable: 0, complete: true });
    expect((await run(page([hold({ id: 1 }), hold({ id: 2 })]), { ...PERIOD, limit: 1 })).out).toMatchObject({ total: 2, complete: false });
    expect((await run(page([hold()]), { to: "2030-12-31" })).out).toMatchObject({ total: 1, complete: false });
    // two pages that end inside the period, the third left unread
    const more = page([hold({ id: 1 })], MORE.replace("02-01-2031", "22-12-2030"));
    const { out, calls } = await run([more, page([hold({ id: 2, date: "Man 23. dec 2030" })], MORE)], PERIOD);
    expect(calls).toHaveLength(2);
    expect(out).toMatchObject({ total: 2, complete: false });
    // a next page that starts before the first one ended is no next page of it
    const back = await run([page([hold({ id: 1, date: "Man 23. dec 2030" })], MORE), page([hold({ id: 2, date: "Søn 22. dec 2030" })])], PERIOD);
    expect(back.out).toMatchObject({ total: 2, complete: false });
  });

  test("an empty list is an empty list; a page of another shape is Drift", async () => {
    expect((await run(page([]), PERIOD)).out).toMatchObject({ events: [], complete: true });
    expect((await failure(run("<html><body><p>Planted</p></body></html>", PERIOD))).kind).toBe("drift");
    // no hold readable, none a saunagus (the category no longer filters), a next-page link of another shape
    expect((await failure(run(page([hold({ hours: "Snart" })]), PERIOD))).kind).toBe("drift");
    expect((await failure(run(page([hold({ title: "Crawl for voksne", place: "Vandkulturhuset: Bassin" })]), PERIOD))).kind).toBe("drift");
    expect((await failure(run(page([hold()], "proc_side.asp?id=1"), PERIOD))).kind).toBe("drift");
  });

  test("bad input fails before any request", async () => {
    expect((eventList.args as any).safeParse({ from: "2030-02-30" }).success).toBe(false);
    const { calls } = await run(page([]), PERIOD);
    expect(calls.length).toBeGreaterThan(0);
    const f = fakeFetch(() => html(page([])));
    const c = new Client(site, makeDeps(f.fetch, home.dir).deps, { confirm: false });
    const e = await failure(eventList.run((eventList.args as any).parse({ from: "2030-12-02", to: "2030-12-01" }), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} }));
    expect(e.kind).toBe("input");
    expect(f.calls).toEqual([]);
  });
});

describe("the calendar's events", () => {
  const rows = async (events: unknown[], args: Record<string, unknown> = PERIOD) => (await run(page([]), args, calendar(events))).out;

  test("reads an event into a row from the calendar's one page, with the honest user-agent and no cookie", async () => {
    const { out, own } = await run(page([hold()]), PERIOD, calendar([event()]));
    expect(own.map((c) => [c.method, c.url])).toEqual([["GET", CALENDAR]]);
    expect(own[0]!.headers["user-agent"]).toBe(UA);
    expect(own[0]!.headers.cookie).toBeUndefined();
    expect(out).toMatchObject({ total: 2, complete: true, unreadable: 0 });
    expect(out.events[0]).toEqual({
      id: "e1",
      title: "Planted Aften",
      category: "Event",
      audience: ["Voksne"],
      date: "2030-12-20",
      time: "18:40",
      endTime: "20:30",
      venue: "DGI Byen, Vandkulturhuset",
      address: "Tietgensgade 65, 1704 København V",
      area: "kbh",
      priceDKK: 110,
      free: false,
      priceText: "110 kr.",
      ageFrom: null,
      soldOut: null,
      cancelled: false,
      url: "https://www.dgibyen.dk/da/dgi-byens-kalender/planted-aften",
      ticketUrl: "https://dgi-byen.halbooking.dk/proc_formular.asp?formular=1",
      description: "Planted kort tekst. Planted & tekst.",
    });
    // a saunagus has none of the calendar's own fields
    expect(out.events[1]).toMatchObject({ id: "70001" });
    expect(Object.keys(out.events[1])).not.toContain("category");
  });

  test("the booking list's session never goes to the calendar's host", async () => {
    const f = fakeFetch((r) => html(r.url === CALENDAR ? calendar([]) : page([])));
    const c = new Client(site, makeDeps(f.fetch, home.dir).deps, { session: { headers: { cookie: "planted=1" }, ids: {}, savedAt: new Date().toISOString() } });
    await c.call(listHolds, { kategori: "508" });
    await c.call(listCalendar, {});
    expect(f.calls.map((r) => [new URL(r.url).host, r.headers.cookie ?? "none"])).toEqual([["dgi-byen.halbooking.dk", "planted=1"], ["www.dgibyen.dk", "none"]]);
  });

  test("only the period's; one of several days is on its first, with its days in the text; no place given is the house", async () => {
    const camp = event({ id: "camp", tag: "Camp", group: "For større børn og unge", dateText: "19. - 21. december", sortingDate: "2030-12-19T00:00:00", displayDate: "2030-12-21T00:00:00", timeSpan: "09:00-16:00", locationName: "", locationStreet: null, locationPostalCode: null, locationCity: null, text: "<p>For børn i alderen 7-13 år</p>" });
    const { events } = await rows([event(), camp, event({ id: "e3", dateText: "2. januar", sortingDate: "2031-01-02T00:00:00" })]);
    expect(events.map((e: any) => [e.id, e.date])).toEqual([["camp", "2030-12-19"], ["e1", "2030-12-20"]]);
    expect(events[0]).toMatchObject({ category: "Camp", time: "09:00", endTime: "16:00", ageFrom: 7, venue: "DGI Byen", address: "Tietgensgade 65, 1704 København V", description: "19. - 21. december. Planted kort tekst. For børn i alderen 7-13 år" });
    expect((await rows([camp], { from: "2030-12-20", to: "2030-12-31" })).events).toEqual([]);
  });

  test("a long text is a chunk of its own, read by its bytes", async () => {
    const long = "<p>Særlig aften på gulvet.</p>";
    const { out } = await run(page([]), PERIOD, calendar([event({ text: "$4a" })], `4a:T${Buffer.byteLength(long).toString(16)},${long}4b:["$","p",null,{}]\n`));
    expect(out.events).toMatchObject([{ description: "Planted kort tekst. Særlig aften på gulvet." }]);
  });

  test("left out: a saunagus, which the booking list has, a course, what is only for members or a trade", async () => {
    const out = await rows([
      event({ id: "1", title: "Nytårs saunagus - Planted", link: [{ url: "https://dgi-byen.halbooking.dk?hold=70009" }] }),
      event({ id: "2", title: "Julegus" }),
      event({ id: "3", tag: "Forløb" }),
      event({ id: "4", text: "<p>Aftenen er kun for medlemmer.</p>" }),
      event({ id: "5", title: "Planted Konference 2030" }),
      event({ id: "6", text: "<p>En branchemesse for alle i faget.</p>" }),
      // these stay: "august" is no gus, members only pay less, the house has a conference centre
      event({ id: "7", title: "Planted fest i august", prices: [{ label: "Pris", price: "100", memberLabel: "DGI Byen medlemspris", memberPrice: "50" }] }),
      event({ id: "8", text: "<p>Vi mødes i vores konferencehus. Medlemmer af klubben får rabat.</p>" }),
    ]);
    expect(out.events.map((e: any) => e.id).sort()).toEqual(["7", "8"]);
    expect(out).toMatchObject({ complete: true, unreadable: 0 });
  });

  test("an event booked as a hold of the list is the list's, whatever the calendar calls it", async () => {
    const same = event({ title: "Varme i mørket", link: [{ url: "https://dgi-byen.halbooking.dk?hold=70001" }] });
    const { out } = await run(page([hold({ id: 70001 })]), PERIOD, calendar([same]));
    expect(out.events.map((e: any) => e.id)).toEqual(["70001"]);
    expect((await rows([same])).events).toHaveLength(1);
  });

  test("sold out and cancelled, in the title or under the price; a cancelled one only with --include-cancelled", async () => {
    const events = [
      event({ id: "1", title: "Planted Aften - UDSOLGT" }),
      event({ id: "2", title: "(UDSOLGT) Planted om noget" }),
      event({ id: "3", title: "UDSOLGT! Planted dag - for alle" }),
      event({ id: "4", prices: [{ label: "", price: null, description: "UDSOLGT" }] }),
      event({ id: "5", title: "AFLYST: Planted Aften" }),
    ];
    const out = await rows(events, { ...PERIOD, includeCancelled: true });
    expect(out.events.map((e: any) => [e.id, e.title, e.soldOut, e.cancelled])).toEqual([
      ["1", "Planted Aften", true, false],
      ["2", "Planted om noget", true, false],
      ["3", "Planted dag - for alle", true, false],
      ["4", "Planted Aften", true, false],
      ["5", "Planted Aften", null, true],
    ]);
    expect((await rows(events)).events).toHaveLength(4);
  });

  test("an event with no readable day makes the answer incomplete; an empty calendar is one; a page of another shape is Drift", async () => {
    expect(await rows([event(), event({ id: "2", dateText: "Snart" })])).toMatchObject({ total: 1, unreadable: 1, complete: false });
    // one whose data puts it outside the period says nothing about it
    expect(await rows([event(), event({ id: "2", dateText: "Snart", sortingDate: "2031-05-01T00:00:00" })])).toMatchObject({ total: 1, unreadable: 0, complete: true });
    expect(await rows([])).toMatchObject({ events: [], complete: true });
    expect((await failure(rows([event({ dateText: "Snart" })]))).kind).toBe("drift");
    expect((await failure(run(page([hold()]), PERIOD, "<html><body><p>Planted</p></body></html>"))).kind).toBe("drift");
  });

  test("a calendar that cannot be read fails the command, so its events do not look gone", async () => {
    const e = await failure(run(page([hold()]), PERIOD, new Response("", { status: 404 })));
    expect([e.kind, e.message]).toEqual(["drift", expect.stringContaining("GET /da/dgi-byens-kalender")]);
    const down = await failure(run(page([hold()]), PERIOD, new Response("", { status: 503 })));
    expect([down.kind, down.message]).toEqual(["network", "https://www.dgibyen.dk isn't responding (HTTP 503)."]);
  });
});

describe("helpers", () => {
  test("the calendar's days: the first one shown, in the year nearest to its data's own date", () => {
    expect([
      dayOf("22. januar", "2027-01-22T00:00:00"),
      dayOf("15. - 17. februar", "2027-02-15T00:00:00"),
      dayOf("28.februar - 1.marts", "2026-02-28T00:00:00"),
      dayOf("7. maj til 11. juni", "2026-05-08T00:00:00"),
      dayOf("11. oktober - Idrætshuset i DGI Byen", "2026-10-11T00:00:00"),
      dayOf("1. januar", "2026-12-31T00:00:00"),
      dayOf("Snart", "2026-12-31T00:00:00"),
      dayOf("3. Oktober", null),
    ]).toEqual([
      { date: "2027-01-22", several: false },
      { date: "2027-02-15", several: true },
      { date: "2026-02-28", several: true },
      { date: "2026-05-07", several: true },
      { date: "2026-10-11", several: false },
      { date: "2027-01-01", several: false },
      null,
      null,
    ]);
  });

  test("the calendar's hours, as the site has written them", () => {
    expect(["18:40-20:30", "19:00 - 21:00", "kl. 9-15", "11.00 - 13.00 ", "10 - 14 alle dage", "12-16, 10-15", "kl. 19.30", "Se program på linket", "3 timer"].map((s) => Object.values(spanOf(s)))).toEqual([
      ["18:40", "20:30"], ["19:00", "21:00"], ["09:00", "15:00"], ["11:00", "13:00"], ["10:00", "14:00"], ["12:00", "16:00"], ["19:30", null], [null, null], [null, null],
    ]);
  });

  test("the calendar's prices and ages", () => {
    expect(priceIn([{ label: "Early bird", prefix: "Fra", minPrice: "325", maxPrice: "649" }])).toEqual({ priceDKK: 325, priceMaxDKK: 649, free: false, priceText: "325-649 kr." });
    expect(priceIn([{ label: "Billetter", prefix: "Fra", price: "70" }])).toEqual({ priceDKK: 70, free: false, priceText: "Fra 70 kr." });
    expect(priceIn([{ price: "Gratis" }])).toEqual({ priceDKK: 0, free: true, priceText: "Gratis" });
    // the members' own price is not everybody's
    expect(priceIn([{ label: "(ikke medlemmer)", price: "35 kr. for første person" }, { label: "Medlemmer af Planted", price: "Gratis" }])).toEqual({ priceDKK: null, free: null, priceText: "35 kr. for første person" });
    expect(priceIn([])).toEqual({ priceDKK: null, free: null, priceText: null });
    expect([ageIn(["For større børn og unge"], "for unge mellem 9-14 år"), ageIn(["Voksne"], "Aftenen er kun for personer over 20 år."), ageIn(["Alle"], "mellem 20-30 år siden")]).toEqual([9, 20, null]);
  });

  test("a page with no calendar in it is said to be changed", () => {
    expect(readCalendar(["var a = 1"])).toStartWith("the calendar's events changed");
  });

  test("dates, hours and the next-page link", () => {
    expect([dateOf("Man 28. dec 2026"), dateOf("Lør 2. jan 2027"), dateOf("Søn 30. feb 2030"), dateOf("28-12-2026"), dateOf(null)]).toEqual(["2026-12-28", "2027-01-02", null, null, null]);
    expect(hoursOf("14:45 - 15:45")).toEqual({ time: "14:45", endTime: "15:45" });
    expect(hoursOf("7.15-7.55")).toEqual({ time: "07:15", endTime: "07:55" });
    expect(hoursOf("Hele dagen")).toEqual({ time: null, endTime: null });
    expect(moreQuery("proc_liste.asp?liste=liste1&dato=18-01-2027&forrigetype=230&seson=0&scroll=0")).toEqual({ liste: "liste1", dato: "18-01-2027", forrigetype: "230", seson: "0", scroll: "0" });
    expect(moreQuery("proc_liste.asp?liste=liste1&dato=18-01-2027&forrigetype=230&seson=0&scroll=0&kunde=1")).toBe(null);
    expect(moreQuery("proc_liste.asp?dato=18-01-2027")).toBe(null);
  });

  test("a price: the one shown, else a regular class's by its length; never free", () => {
    expect(priceOf("Saunagus 40 min. - Morgenfrisk", null)).toEqual({ priceDKK: 150, free: false, priceText: "150 kr. inkl. adgang til Vandkulturhuset" });
    expect(priceOf("Saunagus 80 min.", undefined)).toMatchObject({ priceDKK: 250 });
    expect(priceOf("Copenhagen Yoga - Saunagus", "DKK 200,00")).toMatchObject({ priceDKK: 200, free: false });
    expect(priceOf("Copenhagen Yoga - Saunagus", null)).toEqual({ priceDKK: null, free: null, priceText: null });
    expect(priceOf("Saunagus 90 min.", null)).toMatchObject({ priceDKK: null });
    expect(priceOf("Planted", "DKK 1.250,00")).toMatchObject({ priceDKK: 1250 });
  });
});
