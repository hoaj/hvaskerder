import { afterEach, beforeEach, expect, test } from "bun:test";
import eventList from "../src/commands/event-list";
import { addressOf, priceOf, timing, whenOf } from "../src/lib/events";
import { Client } from "../src/runtime/call";
import site from "../src/site";
import { failure, fakeFetch, html, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => {
  home = tempHome();
  timing.pauseMs = 0;
});
afterEach(() => home.cleanup());

type Listed = { slug: string; when: string; title?: string; tag?: string | null };
const PAST: Listed = { slug: "gone", when: "1. december 2029, 14.00 - 14.45" };
const link = (e: Listed) => `<li><a href="/det-sker/${e.slug}"><img alt="">${e.tag === null ? "" : `<h5 class="exhibition__tag">${e.tag ?? "Omvisning"}</h5>`} <h3 class="exhibition__title">${e.title ?? "Planted tour"}</h3> <h4 class="exhibition__date"> ${e.when}</h4></a></li>`;
const list = (events: Listed[]) =>
  `<!doctype html><html><body><nav><a href="/det-sker/menu">Det sker</a></nav><main id="main-content"><div class="list__container"><h2>Kommende</h2><ul>${events.map(link).join("")}</ul></div><div class="list__container"><h2>Tidligere</h2><ul>${link(PAST)}</ul></div></main></body></html>`;
const section = (inner: string) => `<div class="article__section">${inner}</div>`;
const page = (praktisk: string, foot = "Den Hirschsprungske Samling <br>Stockholmsgade 20<br>2100 København Ø<br>Tlf. 00 00 00 00") =>
  `<!doctype html><html><body><main id="main-content"><article>${section("<h1>Planted</h1><h2>5. januar</h2>")}${section("<figure><figcaption>A picture</figcaption></figure>")}${section("<div>The <em>text</em>.<br><br>More of it.</div>")}${section(`<h2>Praktisk</h2><div>${praktisk}</div>`)}</article></main><footer><h4>Kontakt</h4><div class="foldable"><div>${foot}</div><ul><li>mail</li></ul></div><div class="foldable"><div>Mandag: lukket</div></div></footer></body></html>`;
const TOUR = "<strong>Pris:</strong> Normal entrébillet til museet. Gratis for årskortholdere.";
const run = async (events: Listed[], pages: Record<string, string>, args: Record<string, unknown>) => {
  const f = fakeFetch(({ url }) => {
    const { pathname } = new URL(url);
    return html(pathname === "/det-sker" ? list(events) : (pages[pathname.split("/")[2]!] ?? "<!doctype html><html><body></body></html>"));
  });
  const c = new Client(site, makeDeps(f.fetch, home.dir).deps, { confirm: false });
  const out = (await eventList.run((eventList.args as any).parse(args), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} })) as any;
  return { out, calls: f.calls };
};
const PERIOD = { from: "2030-01-01", to: "2030-01-31" };

test("whenOf", () => {
  expect(whenOf("3. januar 2030, 14.00 - 14.45")).toEqual({ date: "2030-01-03", time: "14:00", endTime: "14:45" });
  expect(whenOf("6. december 2029, 9.30")).toEqual({ date: "2029-12-06", time: "09:30", endTime: null });
  expect(whenOf("28. januar 2030")).toEqual({ date: "2030-01-28", time: null, endTime: null });
  for (const words of ["3. - 5. januar 2030", "3. januar 2030 - 5. februar 2030", "31. februar 2030, 14.00", "3. januar, 14.00", "3. jan 2030, 14.00", "", null]) expect(whenOf(words)).toBeNull();
});

test("priceOf: kroner only when that is all one pays, free only when the page says the event is", () => {
  expect(priceOf(["Text", "Dørene åbner 18.40. Pris: Alm. billet 175 kr, Årskort billet: 150 kr."])).toEqual({ priceDKK: 175, free: null, priceText: "Alm. billet 175 kr, Årskort billet: 150 kr." });
  expect(priceOf(["Entré til museet, herudover: Alm. billet 75 kr., Stud. billet 50 kr."])).toEqual({ priceDKK: null, free: null, priceText: "Entré til museet, herudover: Alm. billet 75 kr., Stud. billet 50 kr." });
  expect(priceOf(["Pris: Normal entrébillet til museet. Gratis for årskortholdere."])).toEqual({ priceDKK: null, free: null, priceText: "Normal entrébillet til museet. Gratis for årskortholdere." });
  expect(priceOf(["Ingen tilmelding. Arrangementet er gratis. I tilfælde af regn aflyses."])).toEqual({ priceDKK: 0, free: true, priceText: "Gratis" });
  expect(priceOf(["Pris: Gratis."])).toEqual({ priceDKK: 0, free: true, priceText: "Gratis" });
  for (const words of ["75 kr. + entré", "75 kr. ud over entréen", "Gratis med entrébillet"]) expect(priceOf([`Pris: ${words}`])).toEqual({ priceDKK: null, free: null, priceText: words });
  for (const l of ["Omvisningen er gratis med almindelig entré til museet.", "Børn har gratis adgang.", "Materialer er inkluderet i prisen."]) expect(priceOf([l])).toEqual({ priceDKK: null, free: null, priceText: null });
});

test("addressOf: the lines before and at the postcode", () => {
  expect(addressOf(["The house", "Street 20", "2100 København Ø", "Tlf."])).toEqual({ venue: "The house", address: "Street 20, 2100 København Ø" });
  for (const lines of [[], ["The house", "Street 20"], ["2100 København Ø"]]) expect(addressOf(lines)).toBeNull();
});

test("each date is a row, with the page of a tour asked for once, saying what it is", async () => {
  const { out, calls } = await run([{ slug: "tour", when: "10. januar 2030, 14.00 - 14.45" }, { slug: "tour", when: "3. januar 2030, 14.00 - 14.45" }, { slug: "later", when: "3. februar 2030, 14.00" }], { tour: page(TOUR) }, PERIOD);
  expect(calls.map((c) => new URL(c.url).pathname)).toEqual(["/det-sker", "/det-sker/tour"]);
  for (const c of calls) expect(c.headers["user-agent"]).toStartWith("hvaskerder ");
  expect(out).toMatchObject({ total: 2, complete: true, unreadable: 0 });
  expect(out.events.map((e: any) => e.id)).toEqual(["tour-2030-01-03-1400", "tour-2030-01-10-1400"]);
  expect((await run([{ slug: "tour", when: "31. januar 2030" }], { tour: page(TOUR) }, PERIOD)).out).toMatchObject({ complete: true, unreadable: 0, events: [{ id: "tour-2030-01-31", date: "2030-01-31", time: null, endTime: null }] });
  expect(out.events[0]).toEqual({
    id: "tour-2030-01-03-1400", title: "Planted tour", type: "Omvisning", date: "2030-01-03", time: "14:00", endTime: "14:45", venue: "Den Hirschsprungske Samling", address: "Stockholmsgade 20, 2100 København Ø", area: "kbh",
    priceDKK: null, free: null, priceText: "Normal entrébillet til museet. Gratis for årskortholdere.", soldOut: null, cancelled: false, url: "https://www.hirschsprung.dk/det-sker/tour", ticketUrl: null,
    description: "The text.\nMore of it.\nPraktisk\nPris: Normal entrébillet til museet. Gratis for årskortholdere.",
  });
});

test("a talk with a ticket, sold out and cancelled ones, what is for members, a word searched for and the limit", async () => {
  const at = "5. januar 2030, 19.00 - 21.00";
  const events = [{ slug: "talk", when: at, title: "Foredrag", tag: null }, { slug: "full", when: at, title: "Udsolgt: Workshop" }, { slug: "off", when: at, title: "AFLYST: Workshop" }, { slug: "own", when: at, title: "Aften" }];
  const pages = { talk: page('Pris: 150 kr.<br><a href="https://billet.hirschsprung.dk/arrangement?e=x">Køb billet</a>'), full: page(TOUR), off: page(TOUR), own: page("Kun for årskortholdere.") };
  const rows = async (a: object) => (await run(events, pages, { ...PERIOD, ...a })).out;
  expect((await rows({})).events.map((e: any) => [e.title, e.type, e.priceDKK, e.soldOut, e.ticketUrl])).toEqual([["Foredrag", null, 150, null, "https://billet.hirschsprung.dk/arrangement?e=x"], ["Udsolgt: Workshop", "Omvisning", null, true, null]]);
  expect((await rows({ includeCancelled: true, query: "workshop" })).events.map((e: any) => e.cancelled)).toEqual([false, true]);
  expect(await rows({ limit: 1 })).toMatchObject({ complete: false, events: [{ title: "Foredrag" }] });
});

test("not complete: a date or a page that cannot be read; Drift: no dates in the list, no page at all, no address", async () => {
  const ok = { slug: "tour", when: "5. januar 2030, 14.00" };
  expect((await run([ok, { slug: "x", when: "snart" }], { tour: page(TOUR) }, PERIOD)).out).toMatchObject({ total: 1, unreadable: 1, complete: false });
  expect((await run([ok, { slug: "x", when: ok.when }], { tour: page(TOUR) }, PERIOD)).out).toMatchObject({ unreadable: 1, complete: false, events: [{}] });
  expect((await failure(run([ok], {}, PERIOD))).kind).toBe("drift");
  expect((await failure(run([ok], { tour: page(TOUR, "Kontakt os") }, PERIOD))).kind).toBe("drift");
  const f = fakeFetch(() => html(list([]).replace(PAST.when, "snart")));
  const c = new Client(site, makeDeps(f.fetch, home.dir).deps, { confirm: false });
  expect((await failure(eventList.run((eventList.args as any).parse(PERIOD), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} }) as Promise<unknown>)).kind).toBe("drift");
});
