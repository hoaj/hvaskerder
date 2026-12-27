import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { statusOf, today } from "../src/lib/events";
import { timing } from "../src/lib/programme";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => ((home = tempHome()), (timing.pauseMs = 0)));
afterEach(() => home.cleanup());

const html = (body: string) => new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } });
const ask = async (answer: (url: string) => string, args: Record<string, unknown>) => {
  const f = fakeFetch((call: { url: string }) => html(answer(call.url)));
  const c = new Client(site, makeDeps(f.fetch, home.dir).deps, { confirm: false });
  const out = (await eventList.run((eventList.args as any).parse(args), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} })) as any;
  return { out, calls: f.calls };
};
/** Øst for Paradis's, which is one page. */
const run = (body: string, args: Record<string, unknown>) => ask(() => body, { city: "aarhus", ...args });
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

describe("event list --city aarhus", () => {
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
        group: null,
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
    expect((eventList.args as any).safeParse({ city: "svendborg" }).success).toBe(false);
    expect((await failure(run(page([]), { from: "2030-12-02", to: "2030-12-01" }))).kind).toBe("input");
  });
});

type P = { id?: string; label?: string; clock?: string; text?: string; group?: number; closed?: "link" | "button"; begun?: boolean };
type D = { title?: string; showings?: P[] };
// The markup of a film on a day of Park Bio's programme: as Øst for Paradis's, but with the filter's number on the button. A
// school's showing has a link that is not for sale; one that has begun has no link, or no button when it had a word of its own.
const parkShowing = (s: P) => {
  const sold = s.closed ? " inactive notforsale" : "";
  const button = `<button ${s.label === undefined ? "" : `title="${s.label}"`} class="btn-filmtime show_category category_id_${s.group ?? 0} sal darker${s.closed === "button" ? sold : ""}"><span class=" no-hall"></span>${s.clock ?? "19:30"}</button>`;
  const link = s.closed === "button" ? button : `<a class="${s.closed === "link" ? sold : ""}" href="/order_movie_ticket/${s.id ?? "6001"}" target="_self">${button}</a>`;
  if (s.label === undefined && !s.begun) return `<div class="row filmtimes filmtimesTopRow"><div class="col-12">${link}</div></div>`;
  return `<div class="row"><div class="col-12 pl-0 colFilmTimes">${s.begun ? "" : link}</div><div class="d-100"></div>${s.text === undefined ? "" : `<span class="col-12 pl-0 colFilmTimes"><div class="specialeventtxt"><span class="specialeventtxtInside">${s.text} </span></div></span>`}</div>`;
};
const parkFilm = (f: D) => `<div class="col-md-6 col-lg-6 film-wrap-item d-nones"><div class="row sidebytimes boxstyleA"><div class="col-12"><h5>${f.title ?? "Plantet film"}</h5></div>
  <div class="col-6"><div class="film"><a href="/movie_details/601_date=all_dage" class="filmLink"><img alt=""></a></div></div>
  <div class="col-6">${(f.showings ?? [{}]).map(parkShowing).join("")}<div class="row filmtimes filmtimesTopRow">
    <div class="col-12"><a href="/movie_details/601_date=all_dage"><button class="btn-film_readmore">Se alle dage</button></a></div>
    <div class="col-12"><a href="/movie_details/601_date=all_dage#synopsis"><button class="btn-film_readmore">L&#230;s mere</button></a></div></div></div></div></div>`;
const parkPage = (day: string, days: string[], films: D[]) => `<!doctype html><html><body><input type="hidden" id="currentDateControl" value="${day}">
  <div id="dateSelectList"><div class="thedate" data-is-all-days="true" data-is-date="${today()}">Alle</div>${[...days, ...days].map((d) => `<div class="thedate" data-is-all-days="false" data-is-date="${d}">x</div>`).join("")}</div>
  <main role="main" class="container filmtainer"><div id="movieListByShowTime">${films.map(parkFilm).join("")}</div>
  <div class="row colorbox" id="filmCategoriesColors">${[["12", "B&#248;rnefilm"], ["17", "B&#248;rnebiffen (3-6 &#229;r)"], ["24", "Skolevisning"]].map(([id, name]) => `<div class="color colorbox-filter-item-cat" data-category-id="${id}"><span>${name}</span></div>`).join("")}</div></main></body></html>`;
const [ONE, TWO, THREE] = ["2030-12-20", "2030-12-21", "2030-12-23"];
/** The site: a page for each day asked; one with no showing has a film that comes later. */
const park = (programme: Record<string, D[]>, args: object = {}) =>
  ask((url) => {
    const day = url.split("/").at(-1)!;
    return parkPage(day, Object.keys(programme), programme[day] ?? [{ title: "Later", showings: [{ label: "Klassiker", clock: "Klassiker 23/12" }] }]);
  }, { from: ONE, to: "2030-12-31", ...args });
const showings = async (films: D[], args: object = {}) => (await park({ [ONE]: films }, args)).out.events as any[];

describe("event list", () => {
  test("reads the days that have a showing, a page each, into rows of Park Bio", async () => {
    const { out, calls } = await park({ [ONE]: [{ title: "S&#248;ndage", showings: [{ id: "6001", label: "Forpremiere", clock: "Forprem... 16:45", text: "Gl&#230;d dig." }] }], [THREE]: [{ showings: [{ id: "6003" }] }], "2031-01-02": [{}] });
    expect(calls.map((c) => c.url)).toEqual([ONE, THREE].map((d) => `https://www.parkbio.dk/next_day_programme_date/${d}`));
    expect(calls[0]!.headers["user-agent"]).toStartWith("hvaskerder ");
    expect(out).toMatchObject({ source: "Park Bio (parkbio.dk)", total: 2, complete: true, unreadable: 0 });
    expect(out.events[0]).toEqual({
      id: "6001", title: "Søndage", category: "Forpremiere", group: null, special: false, date: ONE, time: "16:45", endTime: null, venue: "Park Bio", address: "Østerbrogade 79, 2100 København Ø", area: "kbh",
      priceDKK: null, free: null, priceText: null, soldOut: null, cancelled: false, url: "https://www.parkbio.dk/movie_details/601_date=all_dage", ticketUrl: "https://www.parkbio.dk/order_movie_ticket/6001", description: "Glæd dig.",
    });
    expect(out.events[1]).toMatchObject({ id: "6003", date: THREE, time: "19:30", category: null, description: null });
  });

  test("a day with no showing is the list of what comes later: none of it is that day's", async () => {
    const { out, calls } = await park({ [THREE]: [{}] }, { from: ONE, to: TWO });
    expect(calls).toHaveLength(1);
    expect(out).toMatchObject({ total: 0, complete: true, unreadable: 0 });
  });

  test("the cinema's filter, its mark on a film from Cinemateket, and a price on the button", async () => {
    const rows = await showings([
      { title: "A", showings: [{ clock: "10:00", group: 17 }] },
      { title: "B", showings: [{ label: "Begynder-bio", clock: "Begynde... 11:00", group: 12, text: "Ingen reklamer, men 1-2 trailere f&#248;r filmen." }] },
      { title: "C - Cin Pr&#230;s", showings: [{ label: "Klassiker", clock: "Klassiker 12:00" }] },
      { title: "D - Cin Pr&#230;s", showings: [{ clock: "13:00" }] },
      { title: "E", showings: [{ label: "Kun 40 kr.", clock: "Kun 40 kr. 14:00", group: 12 }] },
      { title: "F - Dk tale", showings: [{ label: "Event", clock: "Event 15:00" }] },
    ]);
    expect(rows.map((e) => [e.title, e.group, e.category, e.special, e.priceDKK, e.priceText])).toEqual([
      ["A", "Børnebiffen (3-6 år)", null, false, null, null], ["B", "Børnefilm", "Begynder-bio", false, null, null], ["C", null, "Klassiker", false, null, null], ["D", null, "Cinemateket", false, null, null],
      ["E", "Børnefilm", null, false, 40, "Kun 40 kr."], ["F - Dk tale", null, null, false, null, null],
    ]);
  });

  test("not a school's showing, what is for members, or a film club's that does not say anyone may come", async () => {
    const rows = await showings([
      { title: "School by its filter", showings: [{ group: 24 }] },
      { title: "Med Skolen I Biografen" },
      { title: "Not for sale", showings: [{ closed: "link" }] },
      { title: "Members", showings: [{ label: "Event", clock: "Event 10:00", text: "Kun for medlemmer af klubben." }] },
      { title: "Closed", showings: [{ label: "Lukket forestilling", clock: "Lukket ... 10:00" }] },
      { title: "Club", showings: [{ label: "Filmklubben Plantet", clock: "Filmklu... 10:00" }] },
      { title: "Open club", showings: [{ label: "Filmklubben Oluf", clock: "Filmklu... 11:00", text: "En del af filmklubben, men alle kan k&#248;be billet til filmen." }] },
      { title: "Discount", showings: [{ label: "Biografklub Danmark", clock: "Biograf... 12:00" }] },
    ]);
    expect(rows.map((e) => e.title)).toEqual(["Open club", "Discount"]);
  });

  test("today: what has begun is left out, and is no film that cannot be read", async () => {
    const day = today();
    const { out } = await park({ [day]: [{ title: "Begun", showings: [{ closed: "button" }] }, { title: "Begun with a word", showings: [{ begun: true }] }, { title: "Tonight", showings: [{ begun: true }, { id: "6002", clock: "23:59" }] }] }, { from: day, to: day });
    expect(out).toMatchObject({ total: 1, unreadable: 0, complete: false, events: [{ title: "Tonight", time: "23:59" }] });
  });

  test("a period from before today starts with today's page", async () => {
    const { calls } = await park({ [today()]: [{}] }, { from: "2020-01-01", to: today() });
    expect(calls.map((c) => c.url)).toEqual([`https://www.parkbio.dk/next_day_programme_date/${today()}`]);
  });

  test("not complete: a film that cannot be read, a listed day with no film, another day's page, the limit, no day at all", async () => {
    const out = async (programme: Record<string, D[]>, args: object = {}) => (await park(programme, args)).out;
    expect(await out({ [ONE]: [{}, { title: "" }] })).toMatchObject({ total: 1, unreadable: 1, complete: false });
    expect(await out({ [ONE]: [{}, { showings: [] }] })).toMatchObject({ total: 1, unreadable: 1, complete: false });
    expect(await out({ [ONE]: [{}, { showings: [{ label: "Klassiker", clock: "Klassiker 23/12" }] }] })).toMatchObject({ total: 1, unreadable: 1, complete: false });
    // a day still to come shows no showing without its button
    expect(await out({ [ONE]: [{}, { showings: [{ begun: true }] }] })).toMatchObject({ total: 1, unreadable: 1, complete: false });
    expect(await out({ [ONE]: [] })).toMatchObject({ total: 0, unreadable: 1, complete: false });
    expect(await out({ [ONE]: [{}], [TWO]: [{}], [THREE]: [{}] }, { limit: 1 })).toMatchObject({ total: 2, complete: false, events: [{ date: ONE }] });
    expect((await ask(() => parkPage(ONE, [ONE, TWO], [{}]), { from: ONE, to: TWO })).out).toMatchObject({ total: 1, unreadable: 1, complete: false });
    expect((await ask((url) => parkPage(url.split("/").at(-1)!, [], []), { from: ONE })).out).toMatchObject({ total: 0, unreadable: 0, complete: false });
  });

  test("another layout is Drift: no films' place, no day they are on, no film that can be read", async () => {
    const kind = async (body: string) => (await failure(ask(() => body, { from: ONE }))).kind;
    expect(await kind("<!doctype html><html><body><p>New design</p></body></html>")).toBe("drift");
    expect(await kind(parkPage(ONE, [], [{}]))).toBe("drift");
    expect(await kind(parkPage(ONE, [ONE], [{ title: "" }, { showings: [] }]))).toBe("drift");
  });
});
