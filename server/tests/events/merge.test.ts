import { describe, expect, test } from "bun:test";
import { toEvents, type Row } from "../../src/events";
import { likeness, metres } from "../../src/events/merge";
import { DAY, row } from "./helpers";

const sources = (rows: Row[]) => toEvents(rows, DAY).map((e) => e.rows.map((r) => r.source));
const pair = (a: Partial<Row>, b: Partial<Row>) => sources([row({ title: "Planted Concert Night", venue: "Huset", source: "billetto", ...a }), row({ title: "Planted Concert Night", venue: "Huset", ...b })]).length;

describe("titles", () => {
  test.each([
    ["Pokémon-dag", "Pokémon-dag på biblioteket", true],
    ["“Togrejser for begyndere – på skinner”", "Togrejser for begyndere - på skinner", true],
    ["Det er derfor jeg SKÆLVER", "Det der derfor jeg SKÆLVER", true],
    ["UDSOLGT: Evita", "Evita", true],
    ["Julekoncert med Harmonize", "Julekoncert med CopenHarmony", false],
    ["Morgensang", "Morgenyoga", false],
    ["Rose Garden", "Primrose Garden", false],
    ["Rose", "Primrose", false],
    ["Kreativt fællesskab for familier med børn (1-6 år)", "Kreativt fællesskab for familier med børn (7-12 år)", false],
    ["Workshop for børn 3-6 år", "Teater for børn 3-6 år", false],
    ["Jazz på Huset", "Rock på Huset", false],
    ["Duo", "Duo & venner", false],
    ["18 Nov: Find Your Voice on LinkedIn", "Find Your Voice on LinkedIn: a course", true],
    ["🎄", "🎅", false],
    // a country code after a name is no part of it (#133)
    ["ROYA", "Roya (dk)", true],
    ["Guzo (DK)", "GUZO", true],
    ["Kontravoid (US) + Spike Hellis (US)", "Kontravoid + Spike Hellis", true],
    ["Roya (dk)", "Rosa (dk)", false],
    ["Omvisning (EN)", "Omvisning (DA)", false],
    ["Hamlet (EN)", "Hamlet (EN)", true],
    // a compound written apart (#187)
    ["Den Forrykte Julefreds Koncert 2026", "Den Forrykte Julefredskoncert - 2026 !", true],
    // a dinner for all, in Danish and in English (#564)
    ["Communal Dinner at Absalon", "Fællesspisning", true],
    ["Community Dinner at Flok Nordvest", "Fællesspisning tirsdag i FLOK", true],
    ["Communal Dinner at Absalon", "Fællessang", false],
    // two English ones still share two words
    ["Thursday Community Dinner", "Community Dinner Night", true],
    // a weekday in Danish and in English (#587)
    ["MRC Copenhagen - Mandagsløb", "MRC Monday", true],
    ["MRC Copenhagen - Onsdagsløb", "MRC Wednesday", true],
    ["Søndagsjazz på Huset", "Sunday Jazz", true],
    ["MRC Copenhagen - Onsdagsløb", "MRC Monday", false],
    ["Mandagsquiz", "Monday Jazz", false],
    // the day alone is not two words
    ["Onsdagsløb", "Wednesday Run", false],
    // one Danish compound is not two shared words
    ["Fredagsbar med quiz", "Fredagsbar med karaoke", false],
    ["Søndagsmarked for børn: Loppemarked", "Søndagsmarked: Julemarked", false],
  ])("%s / %s", (a, b, same) => {
    expect(likeness(a, b) > 0).toBe(same);
    expect(likeness(b, a) > 0).toBe(same);
  });
});

test("one house's dinner in two languages is one event (#564)", () => {
  const point = { lat: 55.66539, lng: 12.55031 };
  expect(sources([
    row({ source: "mato", title: "Communal Dinner at Absalon", venue: "Absalon Cph", time: "18:00", point }),
    row({ source: "absalon", title: "Fællesspisning", venue: "Folkehuset Absalon", time: "18:00", point }),
  ])).toEqual([["absalon", "mato"]]);
});

describe("a weekly run in two languages (#587)", () => {
  const point = { lat: 55.66857, lng: 12.55989 };
  const address = "Warpigs Brewpub, Flæsketorvet 25, 1711 København V";
  const calendar = row({ source: "kulturkbh", title: "MRC Copenhagen - Onsdagsløb", venue: "Warpigs Brewpub", address, time: "17:30", point });
  /** Facebook's event without a place has its page's name for a venue, and that name's point. */
  const page = (description: string) =>
    row({ source: "facebook", title: "MRC Wednesday", venue: "Mikkeller Running Club Copenhagen", time: "17:30", point: { lat: 55.694645, lng: 12.543223 }, extra: { description } });

  test("is one event, at the place the text names", () => {
    const events = toEvents([page("Details: 📅 Every Wednesday ⏰ 5:30 pm 📍 Warpigs Brewpub The teams: Go Go Gose"), calendar], DAY);
    expect(events.map((e) => e.rows.map((r) => r.source))).toEqual([["facebook", "kulturkbh"]]);
    expect(events[0]).toMatchObject({ venue: "Warpigs Brewpub", address, point });
  });
  test("with a label after the pin", () => {
    expect(sources([page("📍 Meet: Warpigs Brewpub"), calendar])).toEqual([["facebook", "kulturkbh"]]);
  });
  test("after another pin on the line, and after a label of two words", () => {
    expect(sources([page("📍 Start: Fælledparken 📍 Slut: Warpigs Brewpub"), calendar])).toHaveLength(1);
    expect(sources([page("📍 Meeting point: Warpigs Brewpub"), calendar])).toHaveLength(1);
  });
  test("a venue of one word is not read off the start of a longer name", () => {
    const far = row({ source: "kulturkbh", title: "MRC Wednesday", venue: "Tivoli", time: "17:30", point: { lat: 55.6736, lng: 12.5681 } });
    expect(sources([page("📍 Tivoli Congress Center"), far])).toHaveLength(2);
  });
  test("a pin does not reorder rows that are at one place already", () => {
    const lead = row({ source: "billetto", title: "MRC Wednesday", venue: "Warpigs Brewpub", address, time: "17:30", point, extra: { description: "📍 Warpigs Kødbyen" } });
    const other = row({ source: "kulturkbh", title: "MRC Wednesday", venue: "Warpigs Kødbyen", address: "Kødbyen 1", time: "17:30", point: { lat: 55.6684, lng: 12.5601 } });
    expect(toEvents([lead, other], DAY)).toMatchObject([{ venue: "Warpigs Brewpub", address, point }]);
  });
  test("two places stay two when the text names another, or the place only in passing", () => {
    expect(sources([page("📍 Mikkeller & Friends, Nørrebro. Beer at Warpigs Brewpub later"), calendar])).toHaveLength(2);
    expect(sources([page("We end at Warpigs Brewpub"), calendar])).toHaveLength(2);
  });
});

describe("start", () => {
  test("at most 30 minutes apart", () => {
    expect(pair({ time: "19:00" }, { time: "19:30" })).toBe(1);
    expect(pair({ time: "19:00" }, { time: "19:31" })).toBe(2);
  });

  test("across midnight", () => {
    expect(pair({ time: "23:50" }, { date: "2026-12-06", time: "00:10" })).toBe(1);
  });

  test("a row joins the showing with the nearest start, whatever order they come in", () => {
    const b = (time: string) => row({ source: "billetto", title: "Planted Show", venue: "Huset", time });
    const k = (time: string) => row({ source: "kultunaut", title: "Planted Show", venue: "Huset", time });
    for (const rows of [[b("15:00"), k("14:40"), k("15:00")], [k("15:00"), k("14:40"), b("15:00")]]) {
      expect(toEvents(rows, DAY).map((e) => [e.start!.slice(11), e.rows.length])).toEqual([["14:40", 1], ["15:00", 2]]);
    }
  });

  test("a row without a time joins a single showing, and the event gets its time", () => {
    const events = toEvents([row({ source: "kulturkbh", title: "Planted Show", venue: "Huset", time: null }), row({ title: "Planted Show", venue: "Huset", time: "20:00", endTime: "22:00" })], DAY);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ start: `${DAY}T20:00`, end: `${DAY}T22:00` });
  });

  test("a row without a time joins the showing whose title writes a word apart (#187)", () => {
    const events = toEvents([
      row({ source: "facebook", title: "Den Forrykte Julefredskoncert - 2026 !", venue: "Musik Loppen", time: "19:00" }),
      row({ title: "Den Forrykte Julefreds Koncert 2026", venue: "Musikloppen", time: null }),
    ], DAY);
    expect(events.map((e) => [e.start, e.rows.length])).toEqual([[`${DAY}T19:00`, 2]]);
  });

  test("two rows without a time join only on the same title or one containing the other", () => {
    const n = (source: Row["source"], title: string) => row({ source, title, venue: "Huset", time: null });
    expect(sources([n("kulturkbh", "Planted Show"), n("absalon", "Planted Show: the concert")])).toHaveLength(1);
    expect(sources([n("kulturkbh", "Nordisk Lys filmfestival"), n("absalon", "Drømme Nordisk lys")])).toHaveLength(2);
  });

  test("which source lists the second showing does not matter to a row without a time", () => {
    const r = (source: Row["source"], time: string | null) => row({ source, title: "Planted Show", venue: "Huset", time });
    expect(sources([r("kulturkbh", null), r("kultunaut", "19:00"), r("brugbyen", "21:00")])).toHaveLength(3);
  });

  test("a row without a time stays alone when it could be two showings, or only shares words", () => {
    const k = (time: string) => row({ title: "Planted Show", venue: "Huset", time });
    expect(toEvents([row({ source: "kulturkbh", title: "Planted Show", venue: "Huset", time: null }), k("18:00"), k("21:00")], DAY)).toHaveLength(3);
    expect(toEvents([row({ source: "kulturkbh", title: "Nordisk Lys filmfestival", venue: "Huset", time: null }), row({ title: "Drømme Nordisk lys", venue: "Huset" })], DAY)).toHaveLength(2);
  });
});

describe("place", () => {
  test.each([
    ["Huset", "Huset, 2. sal", 1],
    ["Gamle Scene", "Det Kongelige Teater - Gamle Scene", 1],
    ["Kulturhuset BRØK", "BRØK, Brønshøj Kulturhus", 1],
    ["Huset", "Pladsen", 2],
    ["Bar", "Barsel", 2],
    ["Terminal13", "Terminal 13", 1],
    ["Bartof Café", "Bartof Cafe", 1],
    ["Charlie Scott's", "Charlie Scotts", 1],
    ["Kulturhuset Islands Brygge", "kulturhuset islands brygge", 1],
    ["Kulturhuset Islands Brygge", "Islands Brygge Bibliotek", 2],
    ["Spillestedet Stengade", "Stengade", 1],
    ["Osramhuset, Store Sal", "Pilegården, Store Sal", 2],
    ["Vor Frue Kirke, København", "Sankt Pauls Kirke, København", 2],
    ["Medborgerhuset, Nørrebro", "Nørrebro Bibliotek", 2],
    ["Huset, 1. sal", "Byens Palæ, Cafeen på 1. sal", 2],
    ["Biblioteket Rentemestervej", "Kulturstationen Vanløse, Biblioteket", 2],
    ["Vesterbro, Stampesgade 1", "Vesterbro Bibliotek og Kulturhus", 2],
    ["Kulturanstalten - Vesterbro Bibliotek", "Vesterbro Bibliotek og Kulturhus", 1],
    ["BIBLIOTEKET", "Biblioteket", 1],
    ["Værkstedet 3. sal", "Støberiet, værkstedet 3. sal", 2],
    ["Tivoli - Koncertsalen", "Tivoli - Glassalen", 2],
    ["Det Kongelige Teater - Gamle Scene", "Det Kongelige Teater - Skuespilhuset", 2],
    ["Republique, Store Scene", "Store Scene", 2],
    ["København", "Huset", 2],
  ])("%s / %s", (a, b, events) => {
    expect(pair({ venue: a }, { venue: b })).toBe(events);
  });

  test("the same street address agrees, when neither the names nor the points do", () => {
    const tivoli = { address: "Vesterbrogade 3, København V", venue: "Tivoli - Koncertsalen", point: { lat: 55.6731, lng: 12.5711 } };
    const other = { venue: "Koncerthuset", point: { lat: 55.6765, lng: 12.5711 } };
    expect(pair(tivoli, { ...other, address: "Vesterbrogade 3, 1630" })).toBe(1);
    expect(pair(tivoli, { ...other, page: { address: "Vesterbrogade 3, København V" } })).toBe(1);
    expect(pair(tivoli, { ...other, address: "Vesterbrogade 33, København V" })).toBe(2);
    expect(pair(tivoli, other)).toBe(2);
    // points that far apart are of two houses, whatever the text says
    expect(pair(tivoli, { ...other, point: { lat: 55.69, lng: 12.5711 }, address: "Vesterbrogade 3, 1630" })).toBe(2);
    // a room is no house
    const room = { address: "Værkstedet 3. sal, København" };
    expect(pair({ ...room, source: "kulturkbh", venue: "Alfa Bibliotek", point: { lat: 55.68, lng: 12.57 } }, { ...room, venue: "Beta Bibliotek", point: { lat: 55.69, lng: 12.5 } })).toBe(2);
  });
  test("points within 300 m agree when the names do not", () => {
    const at = (m: number) => ({ lat: 55.68 + m / 111_195, lng: 12.57 });
    expect(metres(at(0), at(300))).toBeCloseTo(300, 0);
    expect(pair({ venue: "Svenska Kyrkan", point: at(0) }, { venue: "Gustafskyrkan", point: at(299) })).toBe(1);
    expect(pair({ venue: "Svenska Kyrkan", point: at(0) }, { venue: "Gustafskyrkan", point: at(301) })).toBe(2);
    expect(pair({ venue: "Svenska Kyrkan", point: at(0) }, { venue: "Gustafskyrkan" })).toBe(2);
  });

  test("without a place the titles must be identical", () => {
    expect(pair({}, { venue: null })).toBe(1);
    expect(pair({}, { venue: null, title: "Planted Concert Night at noon" })).toBe(2);
  });
});

test("VEGA's own concert and KultuNaut's of the same name with a country code are one event (#133)", () => {
  const vega = row({ source: "vega", title: "ROYA", time: "20:00", venue: "Store VEGA", address: "Enghavevej 40, 1674 København V" });
  const kultunaut = row({ source: "kultunaut", title: "Roya (dk)", time: "20:00", venue: "VEGA" });
  expect(sources([kultunaut, vega])).toEqual([["vega", "kultunaut"]]);
});

test("a lead without a place takes its place from the first row that has one: it does not bridge two", () => {
  const m = (source: Row["source"], venue: string | null) => row({ source, title: "Morgensang", venue });
  expect(sources([m("kulturkbh", null), m("kultunaut", "Brønshøj Kirke"), m("brugbyen", "Sundby Kirke")])).toEqual([["kulturkbh", "kultunaut"], ["brugbyen"]]);
});

describe("titles that are not alike, but the same people", () => {
  const a = { title: "Festlig aften med operasangere", venue: "Plantehuset", extra: { description: "Med franske Clara Plantin, sopran, og Asmus Hanke Plantesen, tenor." } };
  const b = { title: "Plantet Kammermusik - Nytårskoncert", venue: "Plantehuset Store Teater", extra: { description: "Clara Plantin. Sopran. Asmus Hanke Plantesen. Tenor. Program: senere." } };

  test("two names in both, at the same place and start, are one event", () => {
    expect(pair(a, b)).toBe(1);
    expect(pair(b, a)).toBe(1);
    // the names of one row may stand in its title, and its text on its page
    expect(pair(a, { ...b, title: "Clara Plantin & Asmus Hanke Plantesen", extra: {} })).toBe(1);
    expect(pair(a, { ...b, extra: {}, page: { description: b.extra.description } })).toBe(1);
  });

  test("not at another start or place, nor with one name, nor of one source", () => {
    expect(pair(a, { ...b, time: "19:15" })).toBe(2);
    expect(pair(a, { ...b, venue: "Et andet hus" })).toBe(2);
    expect(pair(a, { ...b, extra: { description: "Clara Plantin. Sopran." } })).toBe(2);
    expect(pair(a, { ...b, source: "billetto" })).toBe(2);
  });

  test("the house's own name and a district's are nobody's", () => {
    const text = "Kom til Plantede Hus på Islands Brygge.";
    expect(pair({ title: "Yoga for alle", venue: "Plantede Hus", extra: { description: text } }, { title: "Skak i caféen", venue: "Plantede Hus, sal 2", extra: { description: text } })).toBe(2);
    const more = `${text} Mød Clara Plantin.`;
    expect(pair({ title: "Yoga for alle", venue: "Plantede Hus", extra: { description: more } }, { title: "Skak i caféen", venue: "Plantede Hus, sal 2", extra: { description: more } })).toBe(2);
  });
});

describe("rows that could go either way", () => {
  const A = "Kreativt fællesskab (1-6 år)";
  const B = "Kreativt fællesskab (7-12 år)";
  const both = (source: Row["source"], ids: [string, string]) => [row({ id: ids[0], source, title: A, venue: "Huset" }), row({ id: ids[1], source, title: B, venue: "Huset" })];
  test("the likest title decides, not the id", () => {
    for (const ids of [["1", "2"], ["2", "1"]] as [string, string][]) {
      const events = toEvents([...both("billetto", ["1", "2"]), ...both("kultunaut", ids)], DAY);
      expect(events.map((e) => e.rows.map((r) => r.title))).toEqual([[A, A], [B, B]]);
    }
  });
  test("the same title before one that contains it", () => {
    const r = (source: Row["source"], id: string, title: string) => row({ source, id, title, venue: "Huset" });
    for (const [x, y] of [["1", "2"], ["2", "1"]] as const) {
      const events = toEvents([r("billetto", "1", "Rundvisning"), r("billetto", "2", "Rundvisning på engelsk"), r("kultunaut", x, "Rundvisning"), r("kultunaut", y, "Rundvisning på engelsk")], DAY);
      expect(events.map((e) => e.rows.map((r) => r.title))).toEqual([["Rundvisning", "Rundvisning"], ["Rundvisning på engelsk", "Rundvisning på engelsk"]]);
    }
  });
  test("a lone row joins the title most like it", () => {
    for (const title of ["Rundvisning på engelsk", "Rundvisning på engelsk for voksne"]) {
      const events = toEvents([row({ source: "billetto", title: "Rundvisning", venue: "Huset" }), row({ source: "billetto", title: "Rundvisning på engelsk", venue: "Huset" }), row({ title, venue: "Huset" })], DAY);
      expect(events.map((e) => [e.title, e.rows.length])).toEqual([["Rundvisning", 1], ["Rundvisning på engelsk", 2]]);
    }
  });
  test("a cancelled row removes its own event, not its neighbour", () => {
    const events = toEvents([row({ source: "billetto", title: A, venue: "Huset" }), row({ title: `AFLYST: ${B}`, venue: "Huset" })], DAY);
    expect(events.map((e) => e.title)).toEqual([A]);
  });
});

describe("one source", () => {
  test("two rows are joined only when title, start and place are identical", () => {
    const k = (over: Partial<Row>) => row({ title: "Planted Workshop", venue: "Huset", ...over });
    expect(sources([k({}), k({})])).toEqual([["kultunaut", "kultunaut"]]);
    expect(sources([k({ title: "Skriveworkshop: Slægt" }), k({ title: "Skriveworkshop - Slægt" })])).toEqual([["kultunaut", "kultunaut"]]);
    expect(sources([k({}), k({ title: "Planted Workshop in clay" })])).toHaveLength(2);
    expect(sources([k({}), k({ time: "19:15" })])).toHaveLength(2);
    expect(sources([k({}), k({ venue: "Huset, 2. sal" })])).toHaveLength(2);
    expect(sources([k({ venue: null, address: "A-vej 1" }), k({ venue: null, address: "B-vej 9" })])).toHaveLength(2);
    expect(sources([k({ title: "🎄" }), k({ title: "🎅" })])).toHaveLength(2);
    expect(sources([k({ title: "Hamlet (EN)" }), k({ title: "Hamlet (DA)" })])).toHaveLength(2);
  });

  test("a group takes one showing of a source; the other stays its own event", () => {
    expect(sources([row({ source: "billetto", title: "Planted Workshop", venue: "Huset" }), row({ title: "Planted Workshop", venue: "Huset" }), row({ title: "Planted Workshop", venue: "Huset", time: "19:20" })])).toEqual([["billetto", "kultunaut"], ["kultunaut"]]);
  });
});

test("every row must match the lead: no chaining from one row to the next", () => {
  const r = (source: Row["source"], time: string) => row({ source, title: "Planted Show", venue: "Huset", time });
  expect(sources([r("billetto", "19:00"), r("kulturkbh", "19:25"), r("kultunaut", "19:50")])).toEqual([["billetto", "kulturkbh"], ["kultunaut"]]);
  const t = (source: Row["source"], title: string, venue = "Huset") => row({ source, title, venue });
  expect(sources([t("billetto", "Planted Show"), t("kulturkbh", "Planted Show Winter Edition"), t("kultunaut", "Winter Edition")])).toEqual([["billetto", "kulturkbh"], ["kultunaut"]]);
  expect(sources([t("billetto", "Planted Show", "Gamle Scene"), t("kulturkbh", "Planted Show", "Det Kongelige Teater - Gamle Scene"), t("kultunaut", "Planted Show", "Det Kongelige Teater")])).toEqual([["billetto", "kulturkbh"], ["kultunaut"]]);
});

describe("one organiser's link", () => {
  const reg = "https://my.raceresult.com/377617/registration";
  // the race's own registration at 09:00; Facebook's event, which links to it, at the host's wrong 21:30
  const race = (over: Partial<Row> = {}) => row({ source: "raceresult", title: "Cph Urban New Year Half", venue: null, address: "Langelinekej 65, 1152 København", time: "09:00", url: reg, ...over });
  const fb = (over: Partial<Row> = {}) =>
    row({ source: "facebook", title: "Cph Urban New Year Half 2026", venue: "Trailman Denmark", time: "21:30", endTime: "23:45", url: "https://www.facebook.com/events/1/", page: { home: `${reg}?fbclid=x` }, ...over });

  test("Facebook's event whose ticket link is the race's own page is that race, at the lead's start and without Facebook's end", () => {
    const events = toEvents([fb(), race()], DAY);
    expect(events.map((e) => e.rows.map((r) => r.source))).toEqual([["raceresult", "facebook"]]);
    expect(events[0]).toMatchObject({ start: `${DAY}T09:00`, end: null, venue: "Trailman Denmark" });
  });

  test("not when the titles are of other events, the link is a front page, or the page is several showings' own", () => {
    expect(sources([fb({ title: "Planted Brunch" }), race()])).toHaveLength(2);
    expect(sources([fb({ page: { home: "https://my.raceresult.com/" } }), race({ url: "https://my.raceresult.com/" })])).toHaveLength(2);
    expect(sources([fb(), race(), race({ time: "14:00" })])).toHaveLength(3);
  });

  test("a show's page that several showings link to ties none of them", () => {
    const show = "https://www.kglteater.dk/koncert/2627/nytaarskoncert-i-operaen-2026/";
    const concert = (source: Row["source"], time: string, over: Partial<Row> = {}) => row({ source, title: "Nytårskoncert i Operaen 2026", venue: "Operaen", time, ...over });
    const rows = [
      concert("kglteater", "19:00", { url: "https://billet.kglteater.dk/da/buyingflow/tickets/1/2/", page: { home: show } }),
      concert("kulturkbh", "19:00", { url: show }),
      concert("kultunaut", "11:00", { venue: "Det Kongelige Teater", page: { home: show } }),
    ];
    expect(toEvents(rows, DAY).map((e) => [e.start, e.rows.map((r) => r.source)])).toEqual([[`${DAY}T11:00`, ["kultunaut"]], [`${DAY}T19:00`, ["kglteater", "kulturkbh"]]]);
  });

  test("the linked row joins its race though another alike row starts nearer", () => {
    const shakeout = fb({ title: "Cph Urban New Year Half shakeout", venue: "Langelinie", time: "08:40", endTime: null, url: "https://www.facebook.com/events/2/", page: {} });
    const events = toEvents([race({ venue: "Langelinie" }), fb(), shakeout], DAY);
    const raceEvent = events.find((e) => e.rows.some((r) => r.source === "raceresult"))!;
    expect(raceEvent.rows.map((r) => [r.source, r.time])).toEqual([["raceresult", "09:00"], ["facebook", "21:30"]]);
    expect(events).toHaveLength(2);
  });

  test("a venue that lists one showing of a show: another source's matinee linking to the show's page stays its own", () => {
    const show = "https://venue.dk/forestilling/juleshow";
    const rows = [row({ source: "kglteater", title: "Juleshow", venue: "Operaen", time: "19:00", url: show }), row({ source: "kultunaut", title: "Juleshow", venue: "Operaen", time: "14:00", page: { home: show } })];
    expect(toEvents(rows, DAY).map((e) => e.start)).toEqual([`${DAY}T14:00`, `${DAY}T19:00`]);
  });

  test("a showing whose own start is near the lead's still gives the end", () => {
    const events = toEvents([fb({ time: "09:15", endTime: "12:00" }), race()], DAY);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ start: `${DAY}T09:00`, end: `${DAY}T12:00` });
  });
});
