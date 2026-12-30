import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import eventList, { timing } from "../src/commands/event-list";
import { closedOf } from "../src/lib/days";
import { pageOperation } from "../src/lib/page";
import { PAGES, PAGE_KEYS, type PageKey } from "../src/lib/pages";
import { concertRow } from "../src/lib/rows";
import { operations } from "../src/registry";
import { Client } from "../src/runtime/call";
import site from "../src/site";
import { failure, fakeFetch, html, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => {
  home = tempHome();
  setSystemTime(new Date("2031-01-06T10:00:00Z")); // a Monday
});
afterEach(() => {
  home.cleanup();
  setSystemTime();
});
const real = { ...timing };
beforeAll(() => void Object.assign(timing, { pauseMs: 0, giveUpMs: 200 }));
afterAll(() => void Object.assign(timing, real));

/** The pages' own wording, a line each, cut to what is read and what stands next to it. */
const TEXT: Record<PageKey, string> = {
  dengyldnekro: `UGEPROGRAM\nUGEPROGRAM - FAST UNDERHOLDNING\nMANDAG - ONSDAG\nPUB-QUIZ\nPub-quiz fra 20.00\nFede præmier\nKROFATTER TIL 99KR FØR 20:00\nALTID gratis at deltage!\nTORSDAG - LØRDAG\nPUB-QUIZ & MUSIK BINGO\nPub-quiz fra 20.00\nMusikbingo fra 23:00\nALTID gratis at deltage!\nÅbningstider\nMan - tor: 17:00 - 00:00\nSøndag: LUKKET`,
  boulevarden: `Ugeprogram\n${[["Tirsdag", "Musikbingo", "20:00"], ["Onsdag", "Musikbingo", "20:00"], ["Torsdag", "Quiz & karaoke", "20:00"], ["Fredag", "Karaoke", "22:00"], ["Lørdag", "Karaoke", "22:00"]].map(([d, w, t]) => `${d}\n${w}\nFra kl.\n${t}\nBook bord`).join("\n")}\nVælg din aften\nKaraoke\nTorsdag · Fredag · Lørdag\nGrib mikrofonen.\nGratis at deltage\nBook bord\nMusikbingo & quiz\nTirsdag · Onsdag · Torsdag\nSaml holdet.\nFra kl. 20:00\nGratis at deltage\nBook bord\nAldersgrænse\nTir - Tor: 18+\nFre - Lør: 20+`,
  guldhornene: `Bodega Bingo\nBodega Quiz\nMusik Quiz\nBodega Bingo\nHvem elsker ikke musik bingo? Vi afholder det hver eneste tirsdag kl. 20.00.\nDet er ikke helt bingo som i kender det.\nBOOK EN BÅS\nBodega Quiz\nPå Guldhornene spiller vi hver onsdag Bodega Quiz!\n● Hver onsdag 20:00\n● GRATIS deltagelse - tilmelding på aftenen.\n● Hold af min. 2 personer kan deltage.\nBOOK EN BÅS\nTorsdags Toner\nI kælderen spiller vi nemlig musikquiz hver torsdag!\nTorsdags Toner er lidt ligesom en almindelig quiz.\nHver torsdag kl. 20:00\nGRATIS deltagelse! Du tilmelder dig på aftenen.\nBOOK EN BÅS\nAldersgrænse\n20+`,
  willis: `Ugens program\nHVERDAGS KONCEPTER\n01\nTirsdags Quiz\nVores egen Musikquiz.\n02\nOnsdags MusikBanko\nDen populære MusikBanko.\n03\nTorsdags Karaoke\nProfessionelt setup.\nHver dag fra kl. 20\nVI HAR BILLIGE PRISER HELE UGEN\nSøndag:\nLukket`,
  tokolde: `Live musik\nHver fredag inviterer vi bands.\nUGEPROGRAM - FAST UNDERHOLDNING\nTORSDAG\nSPORT\nMusikbingo kl 23:00\nFodboldquiz 2.torsdag i md.\nDet er gratis at reservere bord!\nFREDAG\nSPORT & KARAOKE\nKaraoke I kælderen kl 22:00\nLØRDAG\nSPORT & KARAOKE\nKaraoke I kælderen kl 22:00\nSØNDAG\nSPORT\nAldersgrænse\nSøn - Tor: 18+\nFre - Lør: 20+`,
  smagloesquiz: `QUIZ HVER MANDAG KL. 20\nMandag = quiz på Smagløs!\nHver mandag kl. 20 tester vi jeres viden med nye spørgsmål\nMandag 11:00 - 23:00`,
  smagloesloeb: `Smagløs Løbeklubben\nHver mandag kl. 17.00 snører vi løbeskoene og tager ca. 5(ish) km gennem Aarhus.\nIngen tilmelding`,
  pv: `Stand-up hver onsdag\nGratis stand-up open mic i Aarhus\nHver onsdag kl. 20:00 · gratis entré\nTil PV's open mic er scenen åben for komikere.\nHver onsdag kl. 20.00 fyldes kælderen.\nGør aftenen længere\nBemærk: Der er 20+ aldersgrænse fredag og lørdag aften.`,
  kaelderbar: `TIRSDAGS TURNERING\nTirsdags turnering i pool\nTILMELD DIG TIRSDAG TURNERINGEN\nKælder Bar inviterer til poolturnering med formatet Last Man Standing.\nTurneringen koster 30 kr. at deltage i.\n🕖 Start: 19:00\n🕘 Slutter senest: 21:00\nSpilpakken på Kælderbar`,
  studenterbaren: `Pub Quiz\n9 kategorier.\nGratis – ingen tilmelding.\nHver mandag kl. 20:00 i Studenterbaren.\nder er quiz hver anden mandag kl. 20:00.\nOBS: Quizzen skifter mellem at være på dansk og engelsk.\nTilmeld`,
  proudmary: `Live musik\nHver fredag og lørdag fra 20:00–22:00 vil vores live musikere få dig til at synge med.\nLæs mere\nThe Mary Plan\nProud Mary har planer hele ugen. Det er gratis at være med, så book dit bord for at sikre en plads.\nBeer Pong Tournament\nHver tirsdag kl. 21:00\nFind på et holdnavn.\nLæs mere\nMusic Bingo\nHver onsdag kl. 20:00\nKryds DJ'ens sange af.\nPub Quiz\nHver torsdag kl. 19:00\nVi kalder alle hjerner.\nMaryoke\nHver torsdag kl. 21:00\nDu synger med ægte musikere.\nLive musik\nHver fredag og lørdag kl. 20:00\nVores musikere indtager scenen.\nLæs mere\nSports & Burgers\nHver søndag og mandag\nÅbningstider\nAldersgrænse\n20+ (23+ Fre–Lør)`,
  downtownhostel: `Upcoming Events\nEvery Sunday\nGAME NIGHT\nMeet your new best friend.\nStarts at 19:00\nEvery other Wednesday\nPUB QUIZ\nHow much do you know?\nStarts at 20:00\nEvery Monday\nBEER PONG TOURNAMENT\nBuy a pitcher of beer and play!\nStarts at 20:00\nEvery Tuesday, Thursday\nLive music with Morten\nFamous Morten is playing.\nStarts at 20:00\nEvery Friday\nFireball Friday\nThe wildest party.\nStarts at 20:00`,
};
const block = (text: string, attrs = "") => `<div${attrs}>${text.split("\n").map((l) => `<p>${l.replaceAll("&", "&amp;")}</p>`).join("")}</div>`;
const page = (text: string, hidden = "") => `<!doctype html><html><body>${block(text)}${hidden && block(hidden, ' class="elementor-section elementor-hidden-desktop elementor-hidden-tablet elementor-hidden-mobile"')}</body></html>`;

type Card = { slug?: string | null; title?: string; dates?: string; text?: string };
const card = ({ slug = "planted", title = "The Planteds", dates = "20310107T190000Z/20310107T210000Z", text = "A band." }: Card) =>
  `<article class="eventlist-event"><h1>${slug === null ? title : `<a href="/koncerter/${slug}" class="eventlist-title-link">${title}</a>`}</h1><time datetime="2031-01-07">8:00 PM</time><a class="eventlist-meta-export-google" href="http://www.google.com/calendar/event?action=TEMPLATE&amp;text=x&amp;dates=${dates}">Google Calendar</a><div class="eventlist-description"><p>${text}</p></div></article>`;
const PAST = card({ slug: "past", dates: "20301201T190000Z/20301201T210000Z" });
const concerts = (...cards: Card[]) => `<!doctype html><html><body><div class="sqs-events-collection-list">${cards.map(card).join("")}${PAST}</div></body></html>`;

type Answer = string | number | "never" | (() => Response);
const CONCERTS = "https://www.cafesmaglos.com/koncerter";
/** Every page as it is, but those of `over`, each by its key ("concerts" for the list): a page, an HTTP status, or no answer. */
const run = async (args: Record<string, unknown>, over: Partial<Record<PageKey | "concerts", Answer>> = {}) => {
  const f = fakeFetch((req) => {
    const key = req.url === CONCERTS ? "concerts" : PAGE_KEYS.find((k) => PAGES[k].url === req.url);
    if (!key) return html("not found", 404);
    const own = over[key] ?? (key === "concerts" ? concerts() : page(TEXT[key]));
    if (own === "never") return new Promise<Response>(() => {});
    return typeof own === "number" ? html("<p>planted</p>", own) : typeof own === "function" ? own() : html(own);
  });
  const c = new Client(site, { ...makeDeps(f.fetch, home.dir).deps, retryDelays: [] }, { confirm: false });
  const out = (await eventList.run((eventList.args as any).parse(args), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} })) as any;
  eventList.output!.parse(out);
  return { out, calls: f.calls };
};
const WEEK = { city: "aarhus", from: "2031-01-06", to: "2031-01-12", limit: 300 };
const lines = (out: any) => out.events.map((e: any) => `${e.date.slice(8)} ${e.time ?? "--:--"} ${e.title}`);
const of = (out: any, venue: string) => lines({ events: out.events.filter((e: any) => e.venue === venue) });

describe("event list", () => {
  test("a week holds each bar's nights, on the weekdays and at the hours its page states", async () => {
    const { out } = await run(WEEK);
    expect(out).toMatchObject({ complete: true, unreadable: 0, notRead: [] });
    expect(lines(out)).toEqual([
      "06 17:00 Smagløs Løbeklub: 5 km",
      "06 20:00 Pub-quiz på Den Gyldne Kro",
      "06 20:00 Mandagsquiz på Café Smagløs",
      "06 20:00 Pub Quiz i Studenterbaren",
      "07 19:00 Tirsdagsturnering i pool på Kælder Bar",
      "07 20:00 Musikbingo på Boulevarden",
      "07 20:00 Pub-quiz på Den Gyldne Kro",
      "07 20:00 Bodega Bingo på Café Guldhornene",
      "07 --:-- Tirsdags Quiz på Willi's",
      "08 20:00 Musikbingo på Boulevarden",
      "08 20:00 Pub-quiz på Den Gyldne Kro",
      "08 20:00 Bodega Quiz på Café Guldhornene",
      "08 20:00 Stand-up hos PV",
      "08 --:-- Onsdags MusikBanko på Willi's",
      "09 20:00 Quiz & karaoke på Boulevarden",
      "09 20:00 Pub-quiz på Den Gyldne Kro",
      "09 20:00 Torsdags Toner: musikquiz på Café Guldhornene",
      "09 23:00 Musikbingo på Den Gyldne Kro",
      "09 23:00 Musikbingo på To Kolde",
      "09 --:-- Torsdags Karaoke på Willi's",
      "10 20:00 Pub-quiz på Den Gyldne Kro",
      "10 22:00 Karaoke på Boulevarden",
      "10 22:00 Karaoke på To Kolde",
      "10 23:00 Musikbingo på Den Gyldne Kro",
      "11 20:00 Pub-quiz på Den Gyldne Kro",
      "11 22:00 Karaoke på Boulevarden",
      "11 22:00 Karaoke på To Kolde",
      "11 23:00 Musikbingo på Den Gyldne Kro",
    ]);
  });

  // the bar's front page does not take the reader to the night (#592)
  test("a night whose bar has a page or a place on the page for it links to that, the others to the bar's page", async () => {
    const links = async (city: string, venue: string) => Object.fromEntries((await run({ ...WEEK, city })).out.events.filter((e: any) => e.venue === venue).map((e: any) => [e.id.split("-")[1], e.url]));
    const proud = "https://proudmarypub.dk/copenhagen";
    expect(await links("kbh", "Proud Mary Pub")).toEqual({ beerpong: `${proud}/beerpong`, musikbingo: `${proud}/musikbingo`, quiz: `${proud}/pubquiz`, maryoke: `${proud}/maryoke`, livemusik: `${proud}/livemusik` });
    const guld = "https://cafeguldhornene.dk/aarhus";
    expect(await links("aarhus", "Café Guldhornene")).toEqual({ bingo: `${guld}#bodega-bingo`, quiz: `${guld}#bodega-quiz`, musikquiz: `${guld}#musik-quiz` });
    expect(await links("aarhus", "Kælder Bar")).toEqual({ pool: "https://xn--klderbar-j0a.dk/#tirsdagturnering" });
    const willis = "https://willis.nu/#ugens-program";
    expect(await links("aarhus", "Willi's")).toEqual({ quiz: willis, musikbanko: willis, karaoke: willis });
  });

  test("Copenhagen, the city by default: its own bars alone, without the concerts and what is every other week", async () => {
    const { city: _, ...week } = WEEK;
    const { out, calls } = await run(week);
    expect(calls.map((c) => c.url).sort()).toEqual([PAGES.proudmary.url, PAGES.downtownhostel.url].sort());
    expect(out).toMatchObject({ complete: true, unreadable: 0, notRead: [] });
    expect(lines(out)).toEqual([
      "06 20:00 Beer pong-turnering på Copenhagen Downtown Hostel",
      "07 20:00 Livemusik på Copenhagen Downtown Hostel",
      "07 21:00 Beer pong-turnering på Proud Mary",
      "08 20:00 Musikbingo på Proud Mary",
      "09 19:00 Pub quiz på Proud Mary",
      "09 20:00 Livemusik på Copenhagen Downtown Hostel",
      "09 21:00 Maryoke: karaoke med liveband på Proud Mary",
      "10 20:00 Fireball Friday på Copenhagen Downtown Hostel",
      "10 20:00 Livemusik på Proud Mary",
      "11 20:00 Livemusik på Proud Mary",
      "12 19:00 Spilleaften på Copenhagen Downtown Hostel",
    ]);
    const facts = (id: string) => (({ area, free, ageFrom, description }) => [area, free, ageFrom, description])(out.events.find((e: any) => e.id === id));
    expect(facts("proudmary-quiz-2031-01-09")).toEqual(["kbh", true, 20, "Vi kalder alle hjerner."]);
    expect(facts("proudmary-livemusik-2031-01-10")).toEqual(["kbh", true, 23, "Vores musikere indtager scenen."]);
    expect(facts("downtownhostel-spil-2031-01-12")).toEqual(["kbh", null, null, "Meet your new best friend."]);
  });

  test("a row has the price, \"free\" and the age limit only where the page states them for that night", async () => {
    const { out } = await run(WEEK);
    const row = (id: string) => out.events.find((e: any) => e.id === id);
    expect(row("kaelderbar-pool-2031-01-07")).toEqual({
      id: "kaelderbar-pool-2031-01-07",
      title: "Tirsdagsturnering i pool på Kælder Bar",
      category: "Pool",
      date: "2031-01-07",
      time: "19:00",
      endTime: "21:00",
      venue: "Kælder Bar",
      address: "Fiskergade 4, 8000 Aarhus C",
      area: "aarhus",
      priceDKK: 30,
      free: false,
      priceText: "30 kr.",
      ageFrom: null,
      soldOut: null,
      cancelled: false,
      url: "https://xn--klderbar-j0a.dk/#tirsdagturnering",
      ticketUrl: null,
      description: "Kælder Bar inviterer til poolturnering med formatet Last Man Standing.",
    });
    const facts = (id: string) => [row(id).free, row(id).priceDKK, row(id).ageFrom];
    expect(facts("boulevarden-musikbingo-2031-01-07")).toEqual([true, 0, 18]);
    expect(facts("boulevarden-karaoke-2031-01-10")).toEqual([true, 0, 20]);
    expect(facts("dengyldnekro-quiz-2031-01-06")).toEqual([true, 0, null]);
    expect(facts("pv-standup-2031-01-08")).toEqual([true, 0, null]);
    expect(facts("guldhornene-quiz-2031-01-08")).toEqual([true, 0, 20]);
    // free is said of its quizzes, not of its bingo; To Kolde's "gratis" is about booking a table
    expect(facts("guldhornene-bingo-2031-01-07")).toEqual([null, null, 20]);
    expect(facts("tokolde-musikbingo-2031-01-09")).toEqual([null, null, 18]);
    expect(facts("willis-quiz-2031-01-07")).toEqual([null, null, null]);
  });

  test("an hour, a price and an age limit that the page changes come along", async () => {
    const { out } = await run(WEEK, {
      boulevarden: page(TEXT.boulevarden.replaceAll("20:00", "19:30").replace("Tir - Tor: 18+", "Tir - Tor: 21+")),
      kaelderbar: page(TEXT.kaelderbar.replace("30 kr", "40 kr").replace("Start: 19:00", "Start: kl. 18")),
    });
    expect(out.events.find((e: any) => e.id === "boulevarden-musikbingo-2031-01-07")).toMatchObject({ time: "19:30", ageFrom: 21 });
    expect(out.events.find((e: any) => e.id === "kaelderbar-pool-2031-01-07")).toMatchObject({ time: "18:00", endTime: "21:00", priceDKK: 40 });
  });

  test("a night its page no longer states is off: no row, named, and the answer still counts as whole, so the website drops it too", async () => {
    const { out } = await run(WEEK, {
      boulevarden: page(TEXT.boulevarden.replace("Onsdag\nMusikbingo", "Onsdag\nStuds")),
      willis: page(TEXT.willis.replace("Torsdags Karaoke", "Fredags Karaoke")),
    });
    expect(of(out, "Boulevarden").map((l: string) => l.slice(0, 2))).toEqual(["07", "09", "10", "11"]);
    expect(of(out, "Willi's").map((l: string) => l.slice(0, 2))).toEqual(["07", "08"]);
    expect(out).toMatchObject({ complete: true, unreadable: 2 });
    expect(out.notRead).toContainEqual({ venue: "Boulevarden", nights: ["Musikbingo på Boulevarden"], why: "the page no longer states it" });
    expect(out.notRead).toContainEqual({ venue: "Willi's", nights: ["Torsdags Karaoke på Willi's"], why: "the page no longer states it" });
  });

  test("the words of another weekday, another night or an impossible hour do not make a night", async () => {
    const { out } = await run(WEEK, {
      // Friday's karaoke is gone, Saturday's stays; Thursday's quiz has no hour that can be
      tokolde: page(TEXT.tokolde.replace("Karaoke I kælderen kl 22:00\nLØRDAG", "Dart\nLØRDAG")),
      guldhornene: page(TEXT.guldhornene.replace("● Hver onsdag 20:00\n", "").replace("Hver torsdag kl. 20:00", "Hver torsdag kl. 27:00")),
    });
    expect(of(out, "To Kolde")).toEqual(["09 23:00 Musikbingo på To Kolde", "11 22:00 Karaoke på To Kolde"]);
    expect(of(out, "Café Guldhornene")).toEqual(["07 20:00 Bodega Bingo på Café Guldhornene"]);
  });

  test("a part of the page that its builder hides on every screen is not stated", async () => {
    const [before, karaoke] = TEXT.tokolde.split("\nLØRDAG");
    const { out } = await run(WEEK, { tokolde: page(`${before}\nAldersgrænse\nSøn - Tor: 18+\nFre - Lør: 20+`, `LØRDAG${karaoke}`) });
    expect(of(out, "To Kolde")).toEqual(["09 23:00 Musikbingo på To Kolde", "10 22:00 Karaoke på To Kolde"]);
  });

  test("no weekly night on 24-26 December, New Year's Eve and New Year's Day; a concert on one of them stays", async () => {
    setSystemTime(new Date("2030-12-20T10:00:00Z"));
    const { out } = await run({ ...WEEK, from: "2030-12-23", to: "2031-01-02" }, { concerts: concerts({ dates: "20301226T190000Z/20301226T210000Z" }) });
    const days = [...new Set(out.events.filter((e: any) => e.category !== "Koncert").map((e: any) => e.date.slice(5)))];
    expect(days).toEqual(["12-23", "12-27", "12-28", "12-30", "01-02"]);
    expect(out.events.filter((e: any) => e.category === "Koncert").map((e: any) => e.date)).toEqual(["2030-12-26"]);
  });

  test("a period with no night due, as a holiday in Copenhagen, is empty and whole, and asks no page", async () => {
    setSystemTime(new Date("2030-12-30T10:00:00Z"));
    const { out, calls } = await run({ city: "kbh", from: "2030-12-31" });
    expect(out).toMatchObject({ events: [], complete: true, unreadable: 0, notRead: [] });
    expect(calls).toHaveLength(0);
  });

  test("the days a page says it is closed are left out, for that bar alone", async () => {
    const { out } = await run({ ...WEEK, to: "2031-01-20" }, {
      studenterbaren: page(`Obs! Baren holder ferielukket fra d. 18. december til og med den 10. januar.\n${TEXT.studenterbaren}`),
      dengyldnekro: page(`${TEXT.dengyldnekro}\nLukket d. 7. og 8. januar`),
    });
    expect(of(out, "Studenterbaren").map((l: string) => l.slice(0, 2))).toEqual(["13", "20"]);
    expect([...new Set(of(out, "Den Gyldne Kro").map((l: string) => l.slice(0, 2)))]).toEqual(["06", "09", "10", "11", "13", "14", "15", "16", "17", "18", "20"]);
    expect(out).toMatchObject({ complete: true, unreadable: 0 });
  });

  test("a closing on days that cannot be read takes the bar's nights with it, and says so", async () => {
    const { out } = await run(WEEK, { willis: page(`${TEXT.willis}\nVi holder lukket i uge 2`) });
    expect(of(out, "Willi's")).toEqual([]);
    expect(out).toMatchObject({ complete: true, unreadable: 3, notRead: [{ venue: "Willi's", why: "the page says that it is closed, on days that could not be read" }] });
  });

  test("one bar that is gone, down or never answers costs its own nights alone", async () => {
    const gone = await run(WEEK, { willis: 404 });
    expect(of(gone.out, "Willi's")).toEqual([]);
    expect(gone.out.events).toHaveLength(25);
    // gone is dropped, as a night is
    expect(gone.out).toMatchObject({ complete: true, unreadable: 3, notRead: [{ venue: "Willi's", why: "the page has changed" }] });
    for (const answer of [503, "never"] as const) {
      const { out } = await run(WEEK, { willis: answer });
      expect(out.events).toHaveLength(25);
      // what is there now is not known, so the website keeps what it has
      expect(out).toMatchObject({ complete: false, unreadable: 3, notRead: [{ venue: "Willi's", why: "the page did not answer" }] });
    }
  });

  test("a bar whose site refuses the request or sends it elsewhere has not dropped its nights: not whole, so the website keeps them", async () => {
    for (const answer of [403, 401, 418, () => new Response(null, { status: 302, headers: { location: "https://elsewhere.test/" } })]) {
      const { out } = await run(WEEK, { willis: answer });
      expect(of(out, "Willi's")).toEqual([]);
      expect(out).toMatchObject({ complete: false, unreadable: 3, notRead: [{ venue: "Willi's", why: "the site refused the request or sent it elsewhere" }] });
    }
    expect((await run(WEEK, { willis: 410 })).out).toMatchObject({ complete: true, notRead: [{ venue: "Willi's", why: "the page has changed" }] });
  });

  test("a page that states none of its nights is a changed one; when no page can be read, the command fails", async () => {
    const { out } = await run(WEEK, { boulevarden: page("Velkommen") });
    expect(out).toMatchObject({ complete: true, unreadable: 5, notRead: [{ venue: "Boulevarden", why: "the page has changed" }] });
    const all = (a: Answer) => Object.fromEntries([...PAGE_KEYS, "concerts"].map((k) => [k, a]));
    expect(await failure(run(WEEK, all(503)))).toMatchObject({ kind: "network" });
    expect(await failure(run(WEEK, { ...all(503), pv: page("Velkommen") }))).toMatchObject({ kind: "drift" });
  });

  test("only the pages with a night in the period are asked, each once at its own host, saying what it is and with no query", async () => {
    const { calls } = await run({ city: "aarhus", from: "2031-01-10" });
    expect(calls.map((c) => c.url).sort()).toEqual([PAGES.boulevarden.url, PAGES.dengyldnekro.url, PAGES.tokolde.url, CONCERTS].sort());
    const week = await run(WEEK);
    expect(week.calls).toHaveLength(PAGE_KEYS.filter((k) => PAGES[k].city === "aarhus").length + 1);
    for (const c of week.calls) {
      expect(c.method).toBe("GET");
      expect(c.url).not.toContain("?"); // Café Smagløs's robots.txt disallows its query strings
      expect(c.headers["user-agent"]).toBe("hvaskerder (+https://github.com/hoaj/hvaskerder)");
    }
  });

  test("--limit cuts and says so; days gone by are not whole; --to before --from is refused", async () => {
    const cut = (await run({ from: "2031-01-06", to: "2035-01-01", limit: 5 })).out;
    expect(cut.events).toHaveLength(5);
    expect(cut.complete).toBe(false);
    expect((await run({ from: "2031-01-05", to: "2031-01-06" })).out.complete).toBe(false);
    expect(await failure(run({ from: "2031-01-06", to: "2031-01-05" }))).toMatchObject({ kind: "input" });
  });
});

describe("the concerts at Café Smagløs", () => {
  test("a card is a row at the start its calendar link holds, in Copenhagen time, summer and winter", async () => {
    const list = concerts({ slug: "a" }, { slug: "b", dates: "20310701T180000Z/20310701T200000Z", text: "Gratis entré" });
    const [a, b] = await Promise.all(["2031-01-07", "2031-07-01"].map(async (from) => (await run({ city: "aarhus", from }, { concerts: list })).out.events.find((e: any) => e.category === "Koncert")));
    expect(a).toMatchObject({ id: "smagloes-a", title: "The Planteds", date: "2031-01-07", time: "20:00", endTime: "22:00", venue: "Café Smagløs", address: "Klostertorvet 7, 8000 Aarhus C", priceDKK: null, free: null, url: `${CONCERTS}/a`, description: "A band." });
    expect(b).toMatchObject({ date: "2031-07-01", time: "20:00", endTime: "22:00", priceDKK: 0, free: true, priceText: "Gratis entré" });
  });

  test("the title loses the place and the status, which is told apart from the text", () => {
    const of = (title: string, lines = ["Udsolgt sidste år"]) => {
      const r = concertRow({ href: "/koncerter/x", title, calendarLink: "http://x/?a=b&dates=20310107T190000Z/20310107T210000Z", lines })!;
      return [r.title, r.soldOut, r.cancelled];
    };
    expect(of("Trine Planted – En aften | Live på Café Smagløs")).toEqual(["Trine Planted – En aften", null, false]);
    expect(of("PLANTED // Café Smagløs – Aarhus")).toEqual(["PLANTED", null, false]);
    expect(of("Julejazz med Planted (Copy)")).toEqual(["Julejazz med Planted", null, false]);
    expect(of("AFLYST: The Planteds")).toEqual(["The Planteds", null, true]);
    expect(of("The Planteds (udsolgt)")).toEqual(["The Planteds", true, false]);
  });

  test("a cancelled one only on request, a closed party never", async () => {
    const list = concerts({ slug: "a", title: "AFLYST: The Planteds" }, { slug: "b", title: "Lukket selskab" });
    const koncerter = (out: any) => out.events.filter((e: any) => e.category === "Koncert").map((e: any) => [e.title, e.cancelled]);
    expect(koncerter((await run(WEEK, { concerts: list })).out)).toEqual([]);
    expect(koncerter((await run({ ...WEEK, includeCancelled: true }, { concerts: list })).out)).toEqual([["The Planteds", true]]);
  });

  test("a card that cannot be read, or a list that is gone, may hide a concert: not whole, and the bars' nights are there", async () => {
    const odd = (await run(WEEK, { concerts: concerts({ slug: null }) })).out;
    expect(odd).toMatchObject({ complete: false, unreadable: 1, notRead: [] });
    for (const answer of [404, 503, page("Koncerter")]) {
      const { out } = await run(WEEK, { concerts: answer });
      expect(out).toMatchObject({ complete: false, unreadable: 1, notRead: [{ venue: "Café Smagløs", nights: ["concerts"] }] });
      expect(out.events).toHaveLength(28);
    }
  });
});

describe("the daily check", () => {
  /** What the registry's own Operation, which `check` calls, says of a page: "" when it is as the table says. */
  const drift = async (key: PageKey, text: string) => {
    const f = fakeFetch(() => html(page(text)));
    const c = new Client(site, { ...makeDeps(f.fetch, home.dir).deps, retryDelays: [] }, { confirm: false });
    const op = operations.find((o) => o.name === pageOperation(key).name)!;
    try {
      await c.call(op, {});
      return "";
    } catch (e) {
      return String((e as { details?: { fingerprint?: string } }).details?.fingerprint).split(":").slice(3).join(":");
    }
  };

  test("every page of the table has its Operation, and passes as it is", async () => {
    for (const key of PAGE_KEYS) expect([key, await drift(key, TEXT[key])]).toEqual([key, ""]);
  });

  test("one night, its price, its age limit or a closing that is no longer understood is Drift that names it", async () => {
    expect(await drift("boulevarden", TEXT.boulevarden.replace("Onsdag\nMusikbingo", "Onsdag\nStuds"))).toBe("zod:nights.onsdagsbingo:invalid_type");
    expect(await drift("kaelderbar", TEXT.kaelderbar.replace("koster 30 kr", "er billig"))).toBe("zod:nights.pool.priceDKK:invalid_type");
    expect(await drift("guldhornene", TEXT.guldhornene.replace("20+", "Spørg"))).toStartWith("zod:nights.bingo.ageFrom:");
    expect(await drift("willis", `${TEXT.willis}\nVi holder lukket i uge 2`)).toStartWith("zod:unclear:");
  });
});

test("the days a page says it is closed, in the ways bars write them", () => {
  const now = "2026-12-27";
  const read = (...text: string[]) => {
    const { closed, unclear } = closedOf(text, now);
    return unclear ? "unclear" : closed.map((s) => (s.from === s.to ? s.from : `${s.from}/${s.to}`)).join(" ");
  };
  expect(read("Baren holder ferielukket fra d. 18. december til og med den 10. januar.")).toBe("2026-12-18/2027-01-10");
  expect(read("Jule åbningstider", "Lukket d. 24 december", "Lukket d. 1 januar")).toBe("2026-12-24 2027-01-01");
  expect(read("Lukket 24.-26. dec. og 31/12")).toBe("2026-12-24/2026-12-26 2026-12-31");
  expect(read("Vi holder lukket d. 24., 25. og 26. december 2026")).toBe("2026-12-24 2026-12-25 2026-12-26");
  expect(read("Mandag d. 4. januar", "Lukket")).toBe("2027-01-04");
  expect(read("Lukket:", "24/12")).toBe("2026-12-24");
  expect(read("Quizzen er på juleferie 23/12 - 3/1")).toBe("2026-12-23/2027-01-03");
  expect(read("Lukket fra 22. december til 4. januar, åbner igen 5. januar")).toBe("2026-12-22/2027-01-04");
  // weekdays before the days, and "between": the days inside the period too, not its two ends alone
  expect(read("Vi holder lukket fra mandag d. 21. december til og med søndag d. 3. januar")).toBe("2026-12-21/2027-01-03");
  expect(read("Lukket torsdag d. 24/12 - lørdag d. 2/1")).toBe("2026-12-24/2027-01-02");
  expect(read("Lukket mellem d. 23. december og d. 4. januar")).toBe("2026-12-23/2027-01-04");
  expect(read("Lukket torsdag d. 24., fredag d. 25. og lørdag d. 26. december")).toBe("2026-12-24 2026-12-25 2026-12-26");
  expect(read("OBS: Ingen pub-quiz mandag d. 4. januar")).toBe("2027-01-04");
  // an ordinary week, a private party, a holiday that is left out anyway
  for (const usual of [["Søndag: LUKKET"], ["Søndag:", "Lukket"], ["Lukket selskab? Skriv til os"], ["Juleaften: lukket"], ["Juleaften: åbent til kl. 14, juledag lukket"], ["Køkkenet lukker 21"], ["Det er ikke udelukket, at du vinder"]]) expect(read(...usual)).toBe("");
  for (const odd of ["Vi holder lukket i uge 29", "Lukket fra d. 22. december", "Lukket t.o.m. 10. januar", "Julelukket fra 22. december og åbner igen 5. januar", "Vi er lukket, men åbner 5. januar", "Quizzen holder sommerferie", "Lukket 30. februar", "Lukket indtil mandag d. 11. januar", "Vi holder lukket fra juleaften til nytårsdag", "Quizzen er aflyst på mandag"]) expect([odd, read(odd)]).toEqual([odd, "unclear"]);
  // the last line of the opening hours stands above the notice, and does not make it an ordinary week's
  expect(read("Søndag: 15.00 – 23.00", "Vi holder lukket i uge 52")).toBe("unclear");
});
