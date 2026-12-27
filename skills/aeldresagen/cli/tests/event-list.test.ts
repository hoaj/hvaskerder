import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import eventList from "../src/commands/event-list";
import { BRANCHES, placeOf, priceOf, timing, titleOf, whenOf } from "../src/lib/events";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => (home = tempHome()));
afterEach(() => home.cleanup());
const real = { ...timing };
beforeAll(() => void (timing.pauseMs = 0));
afterAll(() => void Object.assign(timing, real));

type C = { id: string; category?: string; title?: string; who?: string; when?: string; text?: string };
/** A card of the list, as captured. */
const card = (c: C) => `<li class="o-list-cards__item "><a href="/aktiviteter-og-kurser/kommune/aarhus/aarhus/${c.id}" class="o-list-card o-list-card--wide"><div class="o-list-card__content">
  <span class="o-list-card__label">${c.category ?? "Foredrag og m&#248;der"}</span><h2 class="o-list-card__heading" aria-label="x"> ${c.title ?? "11802 Temam&#248;de. Planted"}</h2>
  <ul class="o-list-card__tags"><li class="o-list-card__tag"><p class="o-list-card__info-text">Aarhus</p></li><li class="o-list-card__tag"><p class="o-list-card__info-text">
${c.who ?? "For alle"}							</p></li><li class="o-list-card__tag"><p class="o-list-card__info-text">${c.when ?? "21.01.2031"}</p></li></ul>
  <p class="o-list-card__description" aria-label="x">${c.text ?? "Planted text"}</p></div></a></li>`;
const list = (cards: C[], total = cards.length) =>
  `<!DOCTYPE html><html lang="da"><body><p>Vi har fundet <span class="js-activity-result-amount">${total}</span> resultater i Aarhus</p><ul class="o-list-cards js-activity-result-list">${cards.map(card).join("\n")}</ul></body></html>`;

type P = { title?: string; lead?: string; box?: string; who?: string; prices?: string[]; when?: string; place?: string; text?: string };
const ONCE = "21.01.2031 kl.13.30-15.30    <br />";
const every = (rule: string, day: string, next: string) => `${rule}<br />Ugedag:<br />${day} kl. 10:00 - 11:15<br />N&#230;ste forekomst:<br />${next}<br />kl. 10:00 - 11:15`;
/** An activity's page, as captured. */
const page = (p: P = {}) => `<!DOCTYPE html><html lang="da"><body><section><div class="page-headline container"><p class="page-headline__topic">Foredrag</p><h1 class="a-headline--xxxlarge">${p.title ?? "11802 Temam&#248;de. Planted talk"}</h1>
  <p class="a-manchet"> ${p.lead ?? "Hold 11802. En planted aften.Ring til Planted, 12 34 56 78, planted@example.com"} </p></div>
  <section class="activity"><section class="deals-view container"><div class="box-unfold">${p.box ?? '<div class="box-unfold__date"><span>Tilmeldingsfrist</span> <b>18.01.2031 kl. 22.00</b></div><a href="https://aeldresagen.membersite.dk/EventSignup/GotoEvent?idNumber=1" class="button">G&#229; til tilmelding</a>'}</div>
  <div class="deals-view__details group"><div class="deals-view__details__item"><h2>Lokalafdeling</h2><p>Aarhus</p><h2>Hvem</h2><p>${p.who ?? "For alle"}</p></div>
  <div class="deals-view__details__item">${p.prices === undefined || p.prices.length ? `<h2>Tilmeldingspris</h2>${(p.prices ?? ["85 kr., Pris medlem online tilmelding", "95 kr., Pris ikke-medlem online tilmelding"]).map((x) => `<p>\n${x}  </p>`).join("")}` : ""}</div>
  <div class="deals-view__details__item"><h2>Hvorn&#229;r</h2>${p.when ?? ONCE}<h2>S&#230;rlige behov</h2>Adgang til teleslynge: Ja</div></div>
  <section class="deals-view__article container"><article class="deals-view__article__content"><h2>M&#248;dested</h2><p>${p.place ?? "Arions Hus, Tulipanvej 28A, Risskov."}</p><h2>Beskrivelse</h2><p>${p.text ?? "Planted beskrivelse."}</p></article></section></section></section></section></body></html>`;

/** Answers each branch's list with `cards`, and each activity's page with `pages[id]` (default: `page()`). */
const run = async (cards: C[] | string, args: Record<string, unknown>, pages: Record<string, string | number> = {}) => {
  const f = fakeFetch((req) => {
    const path = new URL(req.url).pathname;
    const html = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });
    if (path.startsWith("/lokalafdelinger/")) return html(typeof cards === "string" ? cards : list(cards));
    const own = pages[path.split("/").at(-1)!] ?? page();
    return typeof own === "number" ? html("<!doctype html><html></html>", own) : html(own);
  });
  const c = new Client(site, { ...makeDeps(f.fetch, home.dir).deps, retryDelays: [] }, { confirm: false });
  const out = (await eventList.run((eventList.args as any).parse({ city: "aarhus", ...args }), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} })) as any;
  eventList.output!.parse(out);
  return { out, paths: f.calls.map((x) => new URL(x.url).pathname), calls: f.calls };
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
const WEEKS = { from: "2031-01-10", to: "2031-01-31" };

describe("event list", () => {
  test("reads a talk from its page, with one honest request for the list and one for the talk", async () => {
    const { out, paths, calls } = await run([{ id: "751516320-11802-planted" }], WEEKS);
    expect(paths).toEqual(["/lokalafdelinger/aarhus/aktiviteter-og-kurser", "/aktiviteter-og-kurser/kommune/aarhus/aarhus/751516320-11802-planted"]);
    expect(new Headers(calls[0]!.headers as any).get("user-agent")).toBe("hvaskerder (+https://github.com/hoaj/hvaskerder)");
    expect(out).toEqual({
      source: "Ældre Sagen (aeldresagen.dk)",
      complete: true,
      unreadable: 0,
      events: [
        {
          id: "751516320",
          title: "Planted talk",
          category: "Foredrag og møder",
          branch: "Aarhus",
          date: "2031-01-21",
          time: "13:30",
          endTime: "15:30",
          venue: "Arions Hus",
          address: "Tulipanvej 28A, Risskov",
          area: "aarhus",
          priceDKK: 95,
          free: false,
          priceText: "95 kr. (medlemmer 85 kr.)",
          soldOut: null,
          cancelled: false,
          url: "https://www.aeldresagen.dk/aktiviteter-og-kurser/kommune/aarhus/aarhus/751516320-11802-planted",
          ticketUrl: "https://aeldresagen.membersite.dk/EventSignup/GotoEvent?idNumber=1",
          description: "En planted aften. Ring til Planted, [telefon], [e-mail]\nPlanted beskrivelse.",
        },
      ],
    });
  });

  test("every branch of the city is asked", async () => {
    for (const city of ["kbh", "svendborg"] as const) {
      const { paths } = await run([], { ...WEEKS, city });
      expect(paths).toEqual(BRANCHES[city].map((b) => `/lokalafdelinger/${b}/aktiviteter-og-kurser`));
    }
  });

  test("no page is read of what is for members, a class, a span of days or later than the period", async () => {
    const { out, paths } = await run(
      [
        { id: "1-a", who: "Kun for medlemmer" },
        { id: "2-a", category: "Motion", title: "11441 Qi Gong" },
        { id: "3-a", category: "Kreativitet", title: "21741 Akrylmaling" },
        { id: "4-a", when: "Fra 25.01.2031 til 29.01.2031" },
        { id: "5-a", when: "01.02.2031" },
      ],
      WEEKS,
    );
    expect(paths).toHaveLength(1);
    expect(out).toMatchObject({ events: [], complete: true, unreadable: 0 });
  });

  test("a weekly walk one just turns up to is a row every week from its next date", async () => {
    const walk = page({ title: "Traveture i Planted Skov", lead: "Vi går en tur. Tilmelding ikke nødvendig, man møder bare op.", prices: [], when: every("Alle uger", "Torsdag", "Torsdag d. 02.01.2031"), place: "P-pladsen ved Stationsgade." });
    const { out } = await run([{ id: "751478077-walk", category: "Motion", title: "Traveture i Planted Skov", when: "02.01.2031" }], WEEKS, { "751478077-walk": walk });
    expect(out.events.map((e: any) => [e.id, e.time, e.venue, e.address, e.priceDKK, e.free])).toEqual(
      ["2031-01-16", "2031-01-23", "2031-01-30"].map((d) => [`751478077:${d}:10:00`, "10:00", "P-pladsen ved Stationsgade", null, null, null]),
    );
  });

  test("the site names a weekday twice, or several: a row for each hour of each, once", async () => {
    // as every weekly page read on 27 December 2026, after a day of "Ugedag:" with the one line
    const days = (...slots: string[]) => `Alle uger<br />Ugedage:<br />${slots.join("<br />")}<br />N&#230;ste forekomst:<br />Torsdag d. 16.01.2031<br />kl. 10:00 - 11:15`;
    const walk = (when: string) => page({ title: "Traveture", lead: "Ingen tilmelding.", prices: [], when });
    const { out } = await run([{ id: "1-a", category: "Motion", title: "Traveture" }, { id: "2-a", category: "Motion", title: "Traveture" }], { from: "2031-01-10", to: "2031-01-23" }, {
      "1-a": walk(days("Torsdag kl. 10:00 - 11:15", "Torsdag kl. 10:00 - 11:15")),
      "2-a": walk(days("Mandag kl. 13:00 - 14:00", "Torsdag kl. 10:00 - 11:15", "Torsdag kl. 13:00")),
    });
    expect(out).toMatchObject({ complete: true, unreadable: 0 });
    expect(out.events.map((e: any) => [e.id, e.date, e.time, e.endTime])).toEqual([
      ["1:2031-01-16:10:00", "2031-01-16", "10:00", "11:15"],
      ["2:2031-01-16:10:00", "2031-01-16", "10:00", "11:15"],
      ["2:2031-01-16:13:00", "2031-01-16", "13:00", null],
      ["2:2031-01-20:13:00", "2031-01-20", "13:00", "14:00"],
      ["1:2031-01-23:10:00", "2031-01-23", "10:00", "11:15"],
      ["2:2031-01-23:10:00", "2031-01-23", "10:00", "11:15"],
      ["2:2031-01-23:13:00", "2031-01-23", "13:00", null],
    ]);
  });

  test("a season's team or package is no event, and every other week gives only the date the page names", async () => {
    const next = "Fredag d. 17.01.2031";
    const { out } = await run([{ id: "1-package" }, { id: "2-signup" }, { id: "3-other" }, { id: "4-over" }], WEEKS, {
      "1-package": page({ when: every("Alle uger", "Fredag", next), text: "13 foredrag. Mød bare op." }),
      "2-signup": page({ when: every("Alle uger", "Fredag", next), prices: ["0 kr., Pris medlem online tilmelding", "0 kr., Pris ikke-medlem online tilmelding"], text: "Tilmelding nødvendig." }),
      "3-other": page({ when: every("Hver anden uge", "Fredag", next), prices: [], text: "Ingen tilmelding." }),
      "4-over": page({ when: "Hver anden uge<br />Ugedag:<br />Tirsdag kl. 13:00 - 15:30<br />Næste forekomst:<br />" }),
    });
    expect(out.events.map((e: any) => e.id)).toEqual(["3:2031-01-17:10:00"]);
    expect(out).toMatchObject({ complete: true, unreadable: 0 });
  });

  test("left out: a price for members alone, members' meetings, tests, coach trips, and what is outside the city", async () => {
    const pages = {
      "1-a": page({ prices: ["100 kr., Pris medlem online tilmelding"] }),
      "2-a": page({ title: "Medlemsmøde i bydelsgruppe Planted" }),
      "3-a": page({ title: "Test arrangement" }),
      "4-a": page({ place: "Tidspunkt for opsamling v/ Planted Hus fremsendes." }),
      "5-a": page({ place: "Bagsværd Hovedgade 125, 2880 Bagsværd" }),
      "6-a": page({ who: "Kun for medlemmer" }),
      "7-a": page({ when: "Startdato: 18.01.2031 kl. 10.00<br />Slutdato: 22.03.2031 kl. 12.00" }),
    };
    const { out } = await run(Object.keys(pages).map((id) => ({ id })), WEEKS, pages);
    expect(out).toMatchObject({ events: [], complete: true, unreadable: 0 });
  });

  test("sold out once nobody can sign up; cancelled only on request", async () => {
    const pages = { "1-a": page({ box: "<b>Tilmeldingsfristen er overskredet</b>" }), "2-a": page({ title: "AFLYST: Planted talk" }) };
    const cards = [{ id: "1-a" }, { id: "2-a" }];
    expect((await run(cards, WEEKS, pages)).out.events).toMatchObject([{ id: "1", soldOut: true, ticketUrl: null }]);
    // where one just turns up, a deadline that is over closes nothing
    const walk = page({ box: "<b>Tilmeldingsfristen er overskredet</b>", when: every("Alle uger", "Torsdag", "Torsdag d. 16.01.2031"), prices: [], lead: "Ingen tilmelding." });
    expect((await run([{ id: "3-a", category: "Motion", title: "Traveture", when: "16.01.2031" }], { from: "2031-01-16", to: "2031-01-16" }, { "3-a": walk })).out.events).toMatchObject([{ soldOut: null }]);
  });

  test("complete is false when something may be missing", async () => {
    const one = [{ id: "1-a" }, { id: "2-a" }];
    expect((await run(list(one, 3), WEEKS)).out.complete).toBe(false);
    expect((await run(one, { ...WEEKS, limit: 1 })).out).toMatchObject({ complete: false, events: [{}] });
    expect((await run([...one, { id: "3-a", when: "snart" }], WEEKS)).out).toMatchObject({ complete: false, unreadable: 1 });
    // a page that is gone, and one with other words for its hours
    expect((await run(one, WEEKS, { "2-a": 404 })).out).toMatchObject({ complete: false, unreadable: 1, events: [{ id: "1" }] });
    expect((await run(one, WEEKS, { "2-a": page({ when: "engang i januar" }) })).out).toMatchObject({ complete: false, unreadable: 1 });
    const now = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
    expect((await run([], { from: now })).out.complete).toBe(false);
  });

  test("a changed list, and pages none of which can be read, are Drift", async () => {
    expect((await failure(run("<!doctype html><html><body><main></main></body></html>", WEEKS))).kind).toBe("drift");
    expect((await failure(run([{ id: "1-a" }], WEEKS, { "1-a": 404 }))).kind).toBe("drift");
  });
});

test("titles lose the branch's own number, letter and date", () => {
  for (const [raw, title] of [
    ["810.65 Arkitektur ved vandet - Blox -A", "Arkitektur ved vandet - Blox"],
    ["A911 Besøg på hovedkontoret", "Besøg på hovedkontoret"],
    ["21673 5 kajakroere i Østgrønland", "5 kajakroere i Østgrønland"],
    ["21671 Foredrag: En langsom rejse", "En langsom rejse"],
    ["Anders Planted – Linie 3 - 277", "Anders Planted – Linie 3"],
    ["286.47 Suppeaften - 13. januar 2031", "Suppeaften"],
    ["31672 Temamøde - Information om arv m.m.", "Information om arv m.m."],
    ["325 Stavgang 2030/31", "Stavgang"],
    ["100 år med Planted", "100 år med Planted"],
  ] as const)
    expect(titleOf(raw)).toBe(title);
});

test("a place is its name and its address", () => {
  for (const [raw, venue, address] of [
    ["Vester Allé 8, lokale 1.02.", null, "Vester Allé 8, lokale 1.02"],
    ["Arions Hus, Tulipanvej 28A. Risskov.", "Arions Hus", "Tulipanvej 28A, Risskov"],
    ["Ældre Sagen Howitzvej 1, 1. sal Mødelokale M1", "Ældre Sagen", "Howitzvej 1, 1. sal Mødelokale M1"],
    ["Hørgårdens Aktivitetscenter Brydes Alle 30.", "Hørgårdens Aktivitetscenter", "Brydes Alle 30"],
    ["Timotheus Kirken, Christen Bergs Alle 5, 2500 Valby.", "Timotheus Kirken", "Christen Bergs Alle 5, 2500 Valby"],
    ["Mødested: Bryghuspladsen 10", null, "Bryghuspladsen 10"],
    ["DOK 1, stortrappe.", "DOK 1, stortrappe", null],
    ["", null, null],
  ] as const)
    expect(placeOf(raw)).toEqual({ venue, address });
});

test("the price is what one pays who is no member", () => {
  expect(priceOf(["80 kr., Medlem", "90 kr., Ikke-medlem, ikke-pensionist og udenbys"], "")).toMatchObject({ priceDKK: 90, priceText: "90 kr. (medlemmer 80 kr.)" });
  expect(priceOf(["0 kr., Pris medlem online tilmelding", "0 kr., Pris ikke-medlem online tilmelding"], "")).toEqual({ priceDKK: 0, free: true, priceText: "Gratis" });
  expect(priceOf(["100 kr., Pris medlem online tilmelding"], "")).toBe("members");
  expect(priceOf([], "Tilmelding til IT-café koster kr. 50, og du kan tilmelde dig")).toMatchObject({ priceDKK: 50, free: false });
  expect(priceOf([], "Pris: 20 kr. alt inklusive")).toMatchObject({ priceDKK: 20 });
  expect(priceOf([], "Der er gratis adgang.")).toMatchObject({ priceDKK: 0, free: true });
  expect(priceOf([], "Pris pr. medlem. 4650 kr.")).toEqual({ priceDKK: null, free: null, priceText: null });
});

test("other words for the hours are not guessed at", () => {
  expect(whenOf(["21.01.2031 kl.13.30"])).toEqual({ date: "2031-01-21", time: "13:30", endTime: null, rule: "once" });
  expect(whenOf(["31.02.2031 kl.13.30-15.30"])).toBeNull();
  expect(whenOf(["Hver måned", "Næste forekomst:", "Lørdag d. 11.01.2031", "kl. 11:00 - 15:00"])).toMatchObject({ date: "2031-01-11", rule: "again" });
  expect(whenOf([])).toBeNull();
});
