import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { statusOf } from "../src/lib/events";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => (home = tempHome()));
afterEach(() => home.cleanup());

const html = (body: string) => new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } });
const run = async (body: string, args: Record<string, unknown>) => {
  const f = fakeFetch(() => html(body));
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

type S = { id?: string; label?: string; clock?: string; text?: string };
type F = { title?: string; date?: string; showings?: S[] };
const link = (s: S, attrs: string) => `<a class="" href="/order_movie_ticket/${s.id ?? "9001"}" target="_self"><button ${attrs}><span></span>${s.clock ?? "19:30"}</button></a>`;
// The markup of a film on the events page, as captured: a showing with a label has a row of its own, one with none stands with the links.
const special = (s: S) => `<div class="row"><div class="col-12 pl-0 colFilmTimes">${link(s, `title="${s.label}" class="btn-filmtime specialevent"`)}</div><div class="d-100"></div>
  ${s.text === undefined ? "" : `<span class="col-12 pl-0 colFilmTimes"><div class="specialeventtxt"><span class="specialeventtxtInside">${s.text} </span></div></span>`}</div>`;
const film = (f: F) => {
  const all = f.showings ?? [{ label: "Premiere", clock: "Premiere 19:30", text: "Med et glas vin." }];
  return `<div class="col-md-6 film-wrap-item"><div class="row sidebytimes"><div class="col-12"><h5>${f.title ?? "Plantet film"}</h5></div>
    <div class="col-6"><div class="film"><a href="/movie_details/501" class="filmLink"><img alt=""></a></div></div>
    <div class="col-6">${all.filter((s) => s.label !== undefined).map(special).join("")}<div class="row filmtimes filmtimesTopRow">
      ${all.filter((s) => s.label === undefined).map((s) => `<div class="col-12">${link(s, 'class="btn-filmtime"')}</div>`).join("")}
      <div class="col-12"><a href="/movie_details/501_date=all_dage/cat=5"><button class="btn-film_readmore">Se alle dage</button></a></div>
      <div class="col-12"><a href="/movie_details/501_date=${f.date ?? "2030-12-20"}/cat=5#synopsis"><button class="btn-film_readmore">L&#230;s mere</button></a></div></div></div></div></div>`;
};
const page = (films: F[]) => `<!doctype html><html><body><main role="main" class="container  artikel filmtainer category"><h2>EVENTS</h2><p>Vi fylder vores biograf.</p><div class="CategoryDate col-12"><h3>Fredag den 20. december </h3></div>${films.map(film).join("")}</main></body></html>`;
const PERIOD = { from: "2030-12-01", to: "2030-12-31" };
const events = async (films: F[], args: object = PERIOD) => (await run(page(films), { ...PERIOD, ...args })).out.events as any[];

describe("event list", () => {
  test("reads a showing into a row with one load of the events page, saying what it is", async () => {
    const { out, calls } = await run(page([{ title: "S&#248;ndage", showings: [{ id: "9001", label: "PREMIERE M. INSTRUKTØRBESØG", clock: "PREMIER... 19:30", text: "Mød filmens instruktør!" }] }]), PERIOD);
    expect(calls.map((c) => c.url)).toEqual(["https://www.paradisbio.dk/cms_page_291"]);
    expect(calls[0]!.headers["user-agent"]).toStartWith("hvaskerder ");
    expect(out).toMatchObject({ total: 1, complete: true, unreadable: 0 });
    expect(out.events).toEqual([
      {
        id: "9001",
        title: "Søndage",
        category: "PREMIERE M. INSTRUKTØRBESØG",
        special: true,
        date: "2030-12-20",
        time: "19:30",
        endTime: null,
        venue: "Øst for Paradis",
        address: "Paradisgade 9C, 8000 Aarhus C",
        area: "aarhus",
        priceDKK: null,
        free: null,
        priceText: null,
        soldOut: null,
        cancelled: false,
        url: "https://www.paradisbio.dk/movie_details/501_date=2030-12-20/cat=5",
        ticketUrl: "https://www.paradisbio.dk/order_movie_ticket/9001",
        description: "Mød filmens instruktør!",
      },
    ]);
  });

  test("two starts on a day are rows of their own, each with its own text", async () => {
    const rows = await events([{ showings: [{ id: "1", label: "Forpremiere", clock: "Forprem... 21:00" }, { id: "2", label: "Forpremiere", clock: "Forprem... 17:00", text: "Med oplæg." }, { id: "3", clock: "14:00" }] }]);
    expect(rows.map((e) => [e.id, e.time, e.special, e.description])).toEqual([["3", "14:00", false, null], ["2", "17:00", true, "Med oplæg."], ["1", "21:00", false, null]]);
  });

  test("special: something beside the film, or no film at all", async () => {
    const is = async (text: string | undefined, over: { title?: string; label?: string } = {}) => (await events([{ title: over.title, showings: [{ label: over.label ?? "Event", clock: "19:30", text }] }]))[0].special;
    for (const text of [
      "Med oplæg v. en gæst", "Filmen indledes af en professor", "Vi serverer en kold drik", "Vi har frisk kaffe på kanden", "Vi byder på snebolde", "Med en gin &amp; tonic efter filmen.",
      "Nyd et glas bobler", "Forfattertalk m. en forfatter", "En sexolog tager os gennem aftenen", "Prisen inkluderer bogen", "Med efterfølgende filmsnak",
    ]) expect([text, await is(text)]).toEqual([text, true]);
    for (const text of [undefined, "Helaftensfilm", "Et mesterværk på det store lærred!", "Vær blandt de første til at se vinderen af Guldpalmen", "Stalker er tilbage"]) expect([text, await is(text)]).toEqual([text, false]);
    expect(await is(undefined, { label: "Forpremiere" })).toBe(false);
    expect(await is(undefined, { label: "FILM- OG BOGRELEASE" })).toBe(true);
    expect(await is(undefined, { title: "TÆNKEPAUSER I PARADIS: PLANTET" })).toBe(true);
    expect(await is(undefined, { title: "Pitchblack Playback: Planted" })).toBe(true);
    // a film's name says nothing of the evening
    expect(await is(undefined, { title: "Talk to the Planted" })).toBe(false);
  });

  test("Cinemateket's mark leaves the title; a label that says nothing is none", async () => {
    const rows = await events([
      { title: "A - CIN", showings: [{ clock: "18:30" }] },
      { title: "B - CIN", showings: [{ label: "Event", clock: "Event 18:31" }] },
      { title: "C - CIN", showings: [{ label: "Slow Sunday", clock: "Slow Su... 18:32" }] },
      { title: "PLANTET: D", showings: [{ label: "PLANTET:D", clock: "PLANTET:D 18:33" }] },
      { title: "E", showings: [{ label: "", clock: "18:34" }] },
    ]);
    expect(rows.map((e) => [e.title, e.category])).toEqual([["A", "Cinemateket"], ["B", "Cinemateket"], ["C", "Slow Sunday"], ["PLANTET: D", null], ["E", null]]);
  });

  test("free only when the page says so", async () => {
    const rows = await events([{ title: "Gratis julefilm", showings: [{ label: "Event", clock: "Event 14:00" }] }, { showings: [{ label: "Gratis børnefilm", clock: "Gratis ... 14:01" }] }, {}]);
    expect(rows.map((e) => [e.free, e.priceDKK, e.priceText, e.special])).toEqual([[true, 0, "Gratis", true], [true, 0, "Gratis", true], [null, null, null, true]]);
  });

  test("sold out leaves the text, cancelled ones come only with --include-cancelled", async () => {
    const films: F[] = [
      { title: "A – UDSOLGT" },
      { title: "B", showings: [{ label: "UDSOLGT", clock: "UDSOLGT 19:31", text: "Med oplæg." }] },
      { title: "C", showings: [{ label: "Premiere", clock: "Premiere 19:32", text: "AFLYST: Med oplæg." }] },
      { title: "D (AFLYST)", showings: [{ clock: "19:33" }] },
    ];
    const rows = async (a: object) => (await events(films, a)).map((e) => [e.title, e.category, e.soldOut, e.cancelled, e.description]);
    const on = [["A", "Premiere", true, false, "Med et glas vin."], ["B", null, true, false, "Med oplæg."]];
    expect(await rows({})).toEqual(on);
    expect(await rows({ includeCancelled: true })).toEqual([...on, ["C", "Premiere", null, true, "Med oplæg."], ["D", null, null, true, null]]);
    expect(statusOf("Næsten udsolgt")).toMatchObject({ text: "Næsten udsolgt", soldOut: null });
  });

  test("soonest first, and only the period's", async () => {
    const rows = await events([{ title: "Late", date: "2030-12-23" }, { title: "Early", date: "2030-12-22" }, { title: "Next year", date: "2031-01-02" }]);
    expect(rows.map((e) => e.title)).toEqual(["Early", "Late"]);
  });

  test("not complete: an unreadable film of the period, the limit, a page with no film, and a period with today in it", async () => {
    const out = async (films: F[], args: object = PERIOD) => (await run(page(films), args as any)).out;
    expect(await out([{}, { title: "" }])).toMatchObject({ total: 1, unreadable: 1, complete: false });
    expect(await out([{}, { showings: [] }])).toMatchObject({ unreadable: 1, complete: false });
    expect(await out([{}, { showings: [{ clock: "Fra 28.12.2030" }] }])).toMatchObject({ unreadable: 1, complete: false });
    expect(await out([{}, { showings: [{ id: "" }] }])).toMatchObject({ unreadable: 1, complete: false });
    expect(await out([{}, { date: "2030-02-31" }])).toMatchObject({ unreadable: 1, complete: false });
    expect(await out([{}, { title: "", date: "2031-01-02" }])).toMatchObject({ unreadable: 0, complete: true });
    expect(await out([{}, {}], { ...PERIOD, limit: 1 })).toMatchObject({ total: 2, complete: false, events: [{}] });
    expect(await out([])).toMatchObject({ total: 0, complete: false });
    expect(await out([{}], { to: "2030-12-31" })).toMatchObject({ total: 1, complete: false });
  });

  test("another layout, or films none of which can be read, is Drift", async () => {
    expect((await failure(run("<!doctype html><html><body><p>New design</p></body></html>", PERIOD))).kind).toBe("drift");
    expect((await failure(run(page([{ title: "" }, { showings: [] }]), PERIOD))).kind).toBe("drift");
  });

  test("bad input fails before any request", async () => {
    expect((eventList.args as any).safeParse({ from: "2030-02-30" }).success).toBe(false);
    expect((await failure(run(page([]), { from: "2030-12-02", to: "2030-12-01" }))).kind).toBe("input");
  });
});
