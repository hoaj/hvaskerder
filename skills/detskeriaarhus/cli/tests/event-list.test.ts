import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import eventList from "../src/commands/event-list";
import { leftOut, plain, priceOf, timing, type Occurrence } from "../src/lib/events";
import { Client } from "../src/runtime/call";
import { Failure } from "../src/runtime/envelope";
import site from "../src/site";
import { fakeFetch, makeDeps, tempHome } from "./helpers";

const KEY = "DETSKERIAARHUS_API_KEY";
const real = { ...timing, key: process.env[KEY] };
let home: ReturnType<typeof tempHome>;
beforeAll(() => void (timing.pauseMs = 0));
beforeEach(() => {
  home = tempHome();
  process.env[KEY] = "planted-key";
});
afterEach(() => home.cleanup());
afterAll(() => {
  timing.pauseMs = real.pauseMs;
  if (real.key === undefined) delete process.env[KEY];
  else process.env[KEY] = real.key;
});

const PERIOD = { from: "2030-12-16", to: "2030-12-22" };
type Over = Omit<Partial<Occurrence>, "event"> & { event?: Partial<Occurrence["event"]> };
let id = 0;
/** An occurrence as the API's own fixtures have it (https://github.com/itk-dev/event-database-api, tests/resources). */
const occurrence = ({ event, ...o }: Over = {}) => ({
  entityId: ++id, start: "2030-12-18T19:00:00+01:00", end: "2030-12-18T21:00:00+01:00", ticketPriceRange: "125 kr.", room: "M2-6", status: null, ...o,
  event: {
    entityId: 700, title: "Planted Night", excerpt: "A planted line.", description: "<p>More of the <em>text</em> &#038; a word.</p><p>A second line.</p>", url: "https://planted.example/", ticketUrl: "https://tickets.example/1", publicAccess: true,
    organizer: { entityId: 9, name: "Planted Folk", email: "planted@example.dk", url: "https://planted.example/" }, partners: [], occurrences: [], dailyOccurrences: [], tags: ["Koncert"], imageUrls: { small: "", medium: "", large: "" },
    location: { entityId: 4, name: "Folkehuset Planted", image: null, url: null, telephone: null, disabilityAccess: true, mail: null, street: "Planted Gade 2", suite: "", region: "", city: "Aarhus C", country: "Danmark", postalCode: "8000", coordinates: [56.15, 10.21] },
    ...event,
  },
});

/** Answers each page with the next 50 of `all`; `total` is what the API says there are. */
const run = async (all: unknown[], args: Record<string, unknown> = PERIOD, total = all.length) => {
  const f = fakeFetch((req) => {
    const page = Number(new URL(req.url).searchParams.get("page"));
    return Response.json({ "@type": "hydra:Collection", "hydra:totalItems": total, "hydra:member": all.slice((page - 1) * 50, page * 50) }, { headers: { "content-type": "application/ld+json" } });
  });
  const c = new Client(site, { ...makeDeps(f.fetch, home.dir).deps, retryDelays: [] }, { confirm: false });
  const out = (await eventList.run((eventList.args as any).parse(args), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} })) as any;
  eventList.output!.parse(out);
  return { out, calls: f.calls };
};
const titles = async (events: unknown[], args?: Record<string, unknown>) => (await run(events, args)).out.events.map((e: any) => e.title);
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
  test("one filter holds both ends of the period, with the user's own key; an occurrence as a row", async () => {
    const o = occurrence();
    const { out, calls } = await run([o]);
    expect(calls).toHaveLength(1);
    const url = new URL(calls[0]!.url);
    expect(url.origin + url.pathname).toBe("https://api.detskeriaarhus.dk/api/v2/occurrences");
    // A second filter on `start` would be ignored without a word.
    expect([...url.searchParams]).toEqual([["start[between]", "2030-12-15T21:59:59Z..2030-12-22T23:00:00Z"], ["itemsPerPage", "50"], ["page", "1"]]);
    expect(calls[0]!.headers["x-api-key"]).toBe("planted-key");
    expect(calls[0]!.headers["user-agent"]).toStartWith("hvaskerder ");
    expect(out).toMatchObject({ total: 1, complete: true, unreadable: 0 });
    expect(out.events).toEqual([
      {
        id: String(o.entityId), title: "Planted Night", date: "2030-12-18", time: "19:00", endTime: "21:00", venue: "Folkehuset Planted", address: "Planted Gade 2, 8000 Aarhus C", point: { lat: 56.15, lng: 10.21 }, area: "aarhus",
        organiser: "Planted Folk", tags: ["Koncert"], priceMinDKK: 125, priceMaxDKK: 125, priceText: "125 kr.", free: false, soldOut: null, cancelled: false,
        url: "https://aarhusguiden.dk/begivenheder?id=700", ticketUrl: "https://tickets.example/1", description: "A planted line.\nMore of the text & a word.\nA second line.",
      },
    ]);
  });

  test("no key, or one the database refuses, is the user's to mend, and says where a key is had", async () => {
    delete process.env[KEY];
    expect(await failure(run([]))).toMatchObject({ kind: "input", message: expect.stringContaining("kommunikation@mkb.aarhus.dk") });
    process.env[KEY] = "planted-old-key";
    const f = fakeFetch(() => Response.json({ message: "Invalid credentials." }, { status: 401 }));
    const c = new Client(site, { ...makeDeps(f.fetch, home.dir).deps, retryDelays: [] }, { confirm: false });
    const e = await failure(eventList.run((eventList.args as any).parse(PERIOD), { call: (op, vars) => c.call(op, vars), session: { ids: {} }, note: () => {} }) as Promise<unknown>);
    expect(e.kind).toBe("input");
    expect(e.message).toContain("refused the key");
    expect(e.message).not.toContain("planted-old-key");
  });

  test("every page is read; a row lost between two pages, or cut by --limit, is not complete", async () => {
    const many = Array.from({ length: 120 }, () => occurrence());
    const { out, calls } = await run(many, { ...PERIOD, limit: 300 });
    expect(calls.map((c) => new URL(c.url).searchParams.get("page"))).toEqual(["1", "2", "3"]);
    expect(out).toMatchObject({ total: 120, complete: true });
    expect((await run([...many.slice(0, 50), many[49], ...many.slice(51)], { ...PERIOD, limit: 300 }, 120)).out).toMatchObject({ total: 119, complete: false });
    expect((await run(many)).out).toMatchObject({ total: 120, complete: false });
  });

  test("days are Copenhagen's; past midnight, all day, and no end", async () => {
    const at = async (start: string, end: string) => {
      const [e] = (await run([occurrence({ start, end })])).out.events;
      return e && [e.date, e.time, e.endTime];
    };
    expect(await at("2030-12-18T23:00:00+01:00", "2030-12-19T05:00:00+01:00")).toEqual(["2030-12-18", "23:00", "05:00"]);
    expect(await at("2030-12-18T18:00:00+00:00", "2030-12-18T20:00:00+00:00")).toEqual(["2030-12-18", "19:00", "21:00"]);
    expect(await at("2030-12-18T00:00:00+01:00", "2030-12-18T00:00:00+01:00")).toEqual(["2030-12-18", null, null]);
    expect(await at("2030-12-18T15:00:00+01:00", "2030-12-18T15:00:00+01:00")).toEqual(["2030-12-18", "15:00", null]);
    // 23:00 UTC is the next day in Copenhagen: outside the period
    expect(await at("2030-12-22T23:00:00+00:00", "2030-12-23T01:00:00+00:00")).toBeUndefined();
  });

  test("only Aarhus: by postcode, else by town, else the database's word", async () => {
    const at = (title: string, location: object | null) => occurrence({ event: { title, location: location && { ...occurrence().event.location, ...location } } as any });
    expect(await titles([at("Risskov", { postalCode: "8240", city: "Risskov" }), at("Randers", { postalCode: "8900", city: "Randers" }), at("Town", { postalCode: "", city: "Aarhus N" }), at("Other town", { postalCode: null, city: "Odder" }), at("Nowhere", null)])).toEqual(["Risskov", "Town", "Nowhere"]);
    const { out } = await run([at("Nowhere", null), at("No point", { coordinates: [null, null], street: "" })]);
    expect(out.events.map((e: any) => [e.venue, e.address, e.point])).toEqual([[null, null, null], ["Folkehuset Planted", null, null]]);
  });

  test("cancelled by status or title, sold out, --query, and one that cannot be read", async () => {
    const events = [occurrence({ status: "Aflyst" }), occurrence({ event: { title: "AFLYST: Planted Bingo" } }), occurrence({ status: "Udsolgt", event: { title: "Planted Dinner" } })];
    expect(await titles(events)).toEqual(["Planted Dinner"]);
    const { out } = await run(events, { ...PERIOD, includeCancelled: true });
    expect(out.events.map((e: any) => [e.cancelled, e.soldOut])).toEqual([[true, null], [true, null], [false, true]]);
    expect(await titles(events, { ...PERIOD, query: "DINNER folkehuset" })).toEqual(["Planted Dinner"]);
    expect((await run([occurrence(), occurrence({ start: "soon" })])).out).toMatchObject({ total: 1, unreadable: 1, complete: false });
  });

  test("nothing planned is an empty list; a changed answer is Drift", async () => {
    expect((await run([])).out).toMatchObject({ events: [], complete: true });
    const { event, ...bare } = occurrence();
    expect(await failure(run([bare]))).toMatchObject({ kind: "drift" });
  });
});

test("left out: exhibitions, courses, what is not open to all", () => {
  const out = (event: object, o: object = {}) => leftOut(occurrence({ ...o, event }) as Occurrence);
  expect(out({ publicAccess: false })).toBe(true);
  expect(out({}, { start: "2030-12-18T00:00:00+01:00", end: "2031-02-18T00:00:00+01:00" })).toBe(true);
  expect(out({}, { start: "2030-12-18T00:00:00+01:00", end: "2030-12-19T00:00:00+01:00" })).toBe(false);
  for (const title of ["Udstilling: Planted Garden", "Udstilling på Galleri Planted.", "Planted - et gruppeforløb", "Generalforsamling"]) expect(out({ title })).toBe(true);
  for (const title of ["Fernisering i Folkehuset Planted", "Udstilling: rundvisning med Planted", "Fællesspisning", "Hver torsdag: whist"]) expect(out({ title })).toBe(false);
  for (const excerpt of ["4 gange", "Krea-workshop - 4 gange for kun 45 kr."]) expect(out({ excerpt })).toBe(true);
  for (const excerpt of ["Vi mødes 2 gange om måneden", "Mange gange tak"]) expect(out({ excerpt })).toBe(false);
});

test("priceOf", () => {
  const price = (s: string | null, tags?: string[]) => {
    const p = priceOf(s, tags);
    return [p.priceMinDKK, p.priceMaxDKK, p.free, p.priceText];
  };
  expect(price("10.000 Kr.")).toEqual([10000, 10000, false, "10.000 Kr."]);
  expect(price("100-200")).toEqual([100, 200, false, "100-200"]);
  expect(price("Fra 50")).toEqual([50, 50, false, "Fra 50"]);
  expect(price("75,00 kr. inkl. 1 øl, 95 kr. i døren")).toEqual([75, 95, false, "75,00 kr. inkl. 1 øl, 95 kr. i døren"]);
  expect(price("kr. 60 - 80 kr.")).toEqual([60, 80, false, "kr. 60 - 80 kr."]);
  for (const free of ["Gratis", "Gratis adgang", "0 kr."]) expect(price(free)).toEqual([0, 0, true, free]);
  // the text alone says who it is free for
  for (const text of ["Free or 100", "Gratis for medlemmer", "Se hjemmesiden"]) expect(price(text)).toEqual([null, null, null, text]);
  for (const none of [null, "", "0"]) expect(price(none)).toEqual([null, null, null, null]);
  expect(price(null, ["Koncert", "gratis"])).toEqual([0, 0, true, null]);
  expect(price("50 kr.", ["gratis"])).toEqual([50, 50, false, "50 kr."]);
});

test("plain", () => {
  expect(plain("Dungeons &#038; Dragons &aelig;&nbsp;x")).toBe("Dungeons & Dragons æ x");
  expect(plain("<ul><li>One</li><li>Two<br>Three</li></ul>")).toBe("One\nTwo\nThree");
  expect(plain("<p> </p>")).toBeNull();
});
