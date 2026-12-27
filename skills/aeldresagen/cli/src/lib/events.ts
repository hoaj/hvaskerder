// Pure helpers that turn a local branch's list of activities, and an activity's own page, into the command's rows.
import { inCity, type CityId } from "../../../../cities";
import { withoutContacts } from "./contacts";

/** The local branches of Ældre Sagen in each city, by their word in https://www.aeldresagen.dk/lokalafdelinger/<branch>. */
export const BRANCHES: Record<CityId, string[]> = {
  kbh: ["koebenhavn-city", "amager2300", "oesterbro", "broenshoej-vanloese", "valby", "frederiksberg"],
  aarhus: ["aarhus"],
  svendborg: ["svendborg-gudme", "egebjerg"],
};

/** About one request a second. A run that reads for longer than `maxMs` stops there. */
export const timing = { pauseMs: 900, maxMs: 200_000 };

export type Card = { path: string | null; category: string | null; title: string | null; info: string[]; text: string | null };
export type Page = { title: string; lead: string[]; signUp: string | null; signUpUrl: string | null; details: string[]; article: string[] };
export type Parts = { municipality: string; branch: string; activity: string };
type Start = { date: string; time: string; endTime: string | null };
/** `week`: the first of each of the week's hours, when it is held on several weekdays or twice on one. */
export type When = Start & { rule: "once" | "weekly" | "again"; week?: Start[] };
/** An activity of the page: what each of its dates shares, and when it is held. */
export type Activity = { when: When; row: Omit<Row, "id" | "date" | "time" | "endTime"> & { page: string } };

export type Row = {
  id: string;
  title: string;
  category: string | null;
  branch: string;
  date: string;
  time: string;
  endTime: string | null;
  venue: string | null;
  address: string | null;
  area: CityId;
  priceDKK: number | null;
  free: boolean | null;
  priceText: string | null;
  soldOut: true | null;
  cancelled: boolean;
  url: string;
  ticketUrl: string | null;
  description: string | null;
};

export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
const later = (date: string, days: number): string => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const weekday = (date: string): number => new Date(`${date}T12:00:00Z`).getUTCDay();
const line = (s: string | null | undefined): string => (s ?? "").replace(/\s+/g, " ").trim();
/** "14.01.2027" as 2027-01-14; null when there is no such day. */
const isoOf = (s: string | undefined): string | null => {
  const m = /^(\d\d)\.(\d\d)\.(\d{4})$/.exec(s ?? "");
  const iso = m && `${m[3]}-${m[2]}-${m[1]}`;
  return iso && isRealDate(iso) ? iso : null;
};

/** The parts of an activity's address: /aktiviteter-og-kurser/kommune/aarhus/aarhus/751516320-11802-temamoede. */
export function partsOf(path: string | null): Parts | null {
  const m = /^\/aktiviteter-og-kurser\/kommune\/([^/?#]+)\/([^/?#]+)\/(\d[^/?#]*)$/.exec(path ?? "");
  return m && { municipality: m[1]!, branch: m[2]!, activity: m[3]! };
}

/** The categories of the season's teams and classes, which one joins for a season; the list does not say who meets once. */
const CLASSES = /^(?:Motion|Spil|Kreativitet|Sprog, film og litteratur)$/i;
const WALK = /(?<!\p{L})(?:gåtur|travetur|vandretur|stavgang|gå(?:r vi|r)? en (?:\p{L}+ )?tur)/iu;

/**
 * Whether the activity's page is worth a request for a period that ends on `to`: open to all, held by then (the list gives
 * a weekly one's next date), and no team or class, but for the walks one can turn up to. Null when the card cannot be read.
 */
export function isAsked(card: Card, to: string): boolean | null {
  const [, who, when] = card.info.map(line);
  if (!partsOf(card.path) || !line(card.title) || !who || !when) return null;
  if (!/^For alle$/i.test(who)) return /medlem/i.test(who) ? false : null;
  if (CLASSES.test(line(card.category)) && !WALK.test(`${card.title} ${card.text ?? ""}`)) return false;
  if (/^Fra \d\d\.\d\d\.\d{4} til \d\d\.\d\d\.\d{4}$/.test(when)) return false;
  if (/^Månedligt$/i.test(when)) return true;
  const date = isoOf(when);
  return date === null ? null : date <= to;
}

const HEADINGS = ["Lokalafdeling", "Hvem", "Tilmeldingspris", "Hvornår", "Særlige behov"];
/** What stands under each heading of a block: its lines. */
function under(lines: string[], headings: string[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  let own: string[] | null = null;
  for (const l of lines) {
    if (headings.includes(l) && !out.has(l)) out.set(l, (own = []));
    else own?.push(l);
  }
  return out;
}

const CLOCK = "(\\d\\d)[.:](\\d\\d)";
const HOURS = `kl\\. ?${CLOCK}(?: ?[-–] ?${CLOCK})?`;
const DAY = "(\\d\\d\\.\\d\\d\\.\\d{4})";
const ONCE = new RegExp(`^${DAY} ${HOURS}$`);
const SPAN = new RegExp(`^Startdato: ${DAY} kl\\. ?${CLOCK} Slutdato: ${DAY} kl\\. ?${CLOCK}$`);
/** "Ugedage:" has a line for each time of the week it is held, and may name the one time twice. */
const RECURS = new RegExp(`^(\\p{L}+(?: \\p{L}+)*) (?:Ugedage?: .*)?Næste forekomst: \\p{L}+ d\\. ${DAY} ${HOURS}$`, "u");
const WEEKDAYS = ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"];
const WEEKLY = new RegExp(`(${WEEKDAYS.join("|")}) ${HOURS}`, "gi");

/** When it is held; "course" for what lasts several days, null when the text is another than the ones known. */
export function whenOf(lines: string[]): When | "course" | null {
  const text = line(lines.join(" "));
  const hours = (h?: string, m?: string, eh?: string, em?: string) => ({ time: `${h}:${m}`, endTime: eh ? `${eh}:${em}` : null });
  const once = ONCE.exec(text);
  if (once) {
    const date = isoOf(once[1]);
    return date ? { date, ...hours(...once.slice(2)), rule: "once" } : null;
  }
  const span = SPAN.exec(text);
  if (span) {
    const date = isoOf(span[1]);
    if (span[1] !== span[4]) return "course";
    return date ? { date, ...hours(span[2], span[3], span[5], span[6]), rule: "once" } : null;
  }
  // a season that is over, or not begun, has no next date
  if (/^\p{L}+(?: \p{L}+)* Ugedage?: .* Næste forekomst:$/u.test(text)) return "course";
  const recurs = RECURS.exec(text);
  const date = isoOf(recurs?.[2]);
  if (!recurs || !date) return null;
  const next = { date, ...hours(...recurs.slice(3)) };
  // every other week, or every month: only the next date is certain
  if (!/^Alle uger$/i.test(recurs[1]!)) return { ...next, rule: "again" };
  const named = new Map([...text.matchAll(WEEKLY)].map((m) => [m[0].toLowerCase(), m]));
  const week = [...named.values()].map(([, day, ...at]) => ({ date: later(date, (WEEKDAYS.indexOf(day!.toLowerCase()) - weekday(date) + 7) % 7), ...hours(...at) }));
  return { ...next, rule: "weekly", ...(week.length > 1 && { week }) };
}

const NOT_MEMBER = /ikke[- ]?medlem/i;
/** What one pays who is no member: the sign-up's own prices, else what the text says. "members" when only members have a price. */
export function priceOf(lines: string[], text: string): Pick<Row, "priceDKK" | "free" | "priceText"> | "members" {
  const prices = lines.flatMap((l) => {
    const m = /^(\d[\d.]*)(?:,(\d\d))? kr\.?(?:,\s*(.*))?$/.exec(l);
    return m ? [{ kr: Number(`${m[1]!.replaceAll(".", "")}.${m[2] ?? "00"}`), who: m[3] ?? "" }] : [];
  });
  if (prices.length > 0) {
    const own = prices.find((p) => NOT_MEMBER.test(p.who)) ?? prices.find((p) => !/medlem/i.test(p.who));
    if (!own) return "members";
    const member = prices.find((p) => /medlem/i.test(p.who) && !NOT_MEMBER.test(p.who));
    const words = own.kr === 0 ? "Gratis" : `${own.kr} kr.`;
    return { priceDKK: own.kr, free: own.kr === 0, priceText: member && member.kr !== own.kr ? `${words} (medlemmer ${member.kr} kr.)` : words };
  }
  const said = /(?<!\p{L})(?:koster|pris:?) (?:kr\.? ?)?(\d{1,4})(?![\d.]*\d)(?: ?kr|,|\.| )/iu.exec(text)?.[1];
  if (said) return { priceDKK: Number(said), free: false, priceText: `${said} kr.` };
  if (/gratis (?:adgang|entré)|(?:adgang|entré|deltagelse|det) er gratis|gratis og ingen tilmelding/i.test(text)) return { priceDKK: 0, free: true, priceText: "Gratis" };
  return { priceDKK: null, free: null, priceText: null };
}

/** The page says that one just turns up. */
const WALK_IN = /(?:ingen|uden) tilmelding|tilmelding (?:er )?ikke nødvendig|ikke (?:at )?tilmelde|(?:bare|blot) (?:mød(?:er)? )?op(?!\p{L})/iu;
/** The members' own meetings, and the test pages the branches leave behind. */
const NOT_AN_EVENT = /medlemsmøde|generalforsamling|årsmøde|(?<!\p{L})test(?!\p{L})/iu;
/** A day out by coach: it is held somewhere else than where it starts. */
const COACH = /(?<!\p{L})(?:bus(?:tur|rejse)|udflugt|opsamling|bussen (?:kører|afgår))|påskeudflugt/iu;

const SEASON = String.raw`(?:januar|februar|marts|april|maj|juni|juli|august|september|oktober|november|december)`;
/** The title without what is the branch's own: the team's number, the talk's kind and the date. */
export function titleOf(raw: string): string {
  const t = line(raw)
    // "11802 ", "810.65 ", "A911 ", "Hold 277. ": not "100 år med …"
    .replace(/^(?:hold )?(?:[A-Z]?\d{3}|\d{3}\.\d\d|\d{5})(?!\d| ?år)[.:]?\s+(?:- )?/iu, "")
    // " - 277", ", 321"
    .replace(/\s*[-–,] ?\d{3}$/u, "")
    .replace(/\s*[-–] ?A\.?$/u, "")
    .replace(new RegExp(String.raw`\s*[-–,]?\s*(?:d\. )?\d{1,2}\. ${SEASON}(?: \d{4})?$`, "iu"), "")
    .replace(/^(?:temamøde|foredrag)\s?[.:]\s*|^temamøde - /iu, "")
    // the season: "Stavgang 2026/27"
    .replace(/\s+20\d\d\/(?:20)?\d\d$/u, "")
    // not the point of "m.m."
    .replace(/(?<!\.\p{L})[\s.]+$/u, "");
  return t ? t[0]!.toUpperCase() + t.slice(1) : line(raw);
}

const STREET = "vej|gade|stræde|vænge|vang|torvet|torv|pladsen|plads|boulevard|brygge|kaj|kanal|sti|all[eé]";
/** A street with its number, as the last words of a part: "Ældre Sagen Howitzvej 1 M1", "Brydes Alle 30". */
const HOUSE = new RegExp(`^(.*?)((?:\\p{L}[\\p{L}.]*\\s+(?:${STREET})|\\p{L}+(?:${STREET})))\\s+(\\d{1,3}(?!\\d).*)$`, "iu");
/** "Arions Hus, Tulipanvej 28A, Risskov." as its name and its address; a place with no house number is a name alone. */
export function placeOf(raw: string): Pick<Row, "venue" | "address"> {
  const text = line(raw).replace(/^mødested:\s*/i, "").replace(/(?<=\d\p{L}?)\.\s+(?=\p{Lu})/gu, ", ").replace(/[\s.,]+$/, "");
  const parts = text.split(/\s*,\s*/).filter(Boolean);
  const at = parts.findIndex((p) => HOUSE.test(p));
  if (at < 0) return { venue: parts.join(", ") || null, address: null };
  const [, before, street, number] = HOUSE.exec(parts[at]!)!;
  // a name of two words or more before the street is the place's; one word is part of the street ("Christen Bergs Alle")
  const name = at === 0 && /\S\s+\S/.test(before!.trim()) ? before!.trim() : null;
  const house = name ? `${street} ${number}` : parts[at]!;
  return { venue: name ?? (parts.slice(0, at).join(", ") || null), address: [house, ...parts.slice(at + 1)].join(", ") };
}

/** The page's text without the volunteers' phone numbers and e-mails, and without the team's number before it. */
function descriptionOf(page: Page, about: string[]): string | null {
  const lead = page.lead.map((l) => l.replace(/^Hold \d+\.?\s*/i, "").replace(/(?<=\p{Ll}[)!?]?[.!?])(?=\p{Lu})/gu, " "));
  const lines = [...lead, ...about].map(line).filter((l) => /\p{L}/u.test(l));
  return withoutContacts([...new Set(lines)].join("\n")) || null;
}

/** An activity's page as what its dates share; a word for why it is no event of the city's, null when it cannot be read. */
export function read(card: Card, page: Page, city: CityId): Activity | "out" | null {
  const parts = partsOf(card.path);
  const facts = under(page.details, HEADINGS);
  const article = under(page.article, ["Mødested", "Beskrivelse"]);
  const who = line(facts.get("Hvem")?.join(" "));
  const when = whenOf(facts.get("Hvornår") ?? []);
  if (!parts || !who || when === null) return null;
  const about = article.get("Beskrivelse") ?? [];
  const meets = line(article.get("Mødested")?.join(" "));
  const text = line([...page.lead, ...about].join(" "));
  if (!/^For alle$/i.test(who) || when === "course" || NOT_AN_EVENT.test(page.title) || COACH.test(`${page.title} ${meets} ${text}`)) return "out";
  const price = priceOf(facts.get("Tilmeldingspris") ?? [], text);
  if (price === "members") return "out";
  // what recurs is a team one signs up to for the season, but for what one just turns up to
  if (when.rule !== "once" && (!WALK_IN.test(text) || !!price.priceDKK)) return "out";
  const place = placeOf(meets);
  if (inCity(city, /(?<!\d)(\d{4})(?= \p{Lu})/u.exec(place.address ?? "")?.[1]) === false) return "out";
  const signUp = line(page.signUp);
  const url = page.signUpUrl ?? "";
  return {
    when,
    row: {
      page: /^\d+(?:-\d{6,})?/.exec(parts.activity)![0],
      title: titleOf(page.title),
      category: line(card.category) || null,
      branch: line(facts.get("Lokalafdeling")?.join(" ")) || parts.branch,
      ...place,
      area: city,
      ...price,
      // nobody can sign up any more, or every seat is taken; to what recurs one just turns up
      soldOut: (when.rule === "once" && /overskredet|udsolgt|fuldt? ?(?:booket|tegnet)|venteliste/i.test(signUp)) || null,
      cancelled: /(?<!\p{L})aflyst(?!\p{L})/iu.test(`${page.title} ${signUp}`),
      url: `https://www.aeldresagen.dk${card.path}`,
      ticketUrl: /^https:\/\//.test(url) ? url : null,
      description: descriptionOf(page, about),
    },
  };
}

/** The activity's rows in the period: its one date, or the next one and every week after it. */
export function rowsOf({ when, row: { page, ...row } }: Activity, from: string, to: string): Row[] {
  const out: Row[] = [];
  for (const { date: first, time, endTime } of when.week ?? [when]) {
    for (let date = first; date <= to; date = later(date, 7)) {
      if (date >= from) out.push({ id: when.rule === "once" ? page : `${page}:${date}:${time}`, ...row, date, time, endTime });
      if (when.rule !== "weekly") break;
    }
  }
  return out;
}
