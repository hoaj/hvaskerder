// Pure helpers that turn an event in Den Kongelige Samling's calendar, and its own page, into the command's rows.
import { inCity } from "../../../../cities";

export const ORIGIN = "https://denkongeligesamling.dk";
/** The pause before each event's page. Tests change it. */
export const timing = { pauseMs: 1000 };

export type Entry = { name: string; startDate: string; endDate: string; location: string; description: string | null; type: string | null; url: string; isSoldOut: boolean };
export type Page = { facts: { label: string; text: string }[]; lead: string | null; ticket: string | null; street: string; postcode: string; town: string };
export type Span = { first: string; last: string };
type Hours = { time: string | null; endTime: string | null };

export type Row = {
  id: string;
  title: string;
  type: string | null;
  date: string;
  time: string | null;
  endTime: string | null;
  venue: string;
  address: string;
  area: "kbh";
  priceDKK: number | null;
  free: true | null;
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
const dayAfter = (date: string, days: number): string => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const weekday = (date: string): number => new Date(`${date}T12:00:00Z`).getUTCDay();
const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const line = (s: string | null | undefined): string | null => (s ?? "").replace(/\s+/g, " ").trim() || null;

/** The castle and the last part of an event's address. */
export function pageOf(url: string): { castle: string; slug: string } | null {
  const m = /^\/([a-z0-9-]+)\/kalender\/([^/]+)\/$/.exec(url);
  return m && { castle: m[1]!, slug: m[2]! };
}

/** The first and last day of an entry; null when they cannot be read. */
export function spanOf(e: Entry): Span | null {
  const [first, last] = [e.startDate, e.endDate].map((s) => s.slice(0, 10)) as [string, string];
  return isRealDate(first) && isRealDate(last) && first <= last ? { first, last } : null;
}

/**
 * What is no event in Copenhagen that anyone can come to: an exhibition, the tour a castle holds every day of the year as
 * part of the visit, what is for its club, and the castles in other towns, whose pages are not asked for.
 */
export const isLeftOut = (e: Entry): boolean =>
  /^(?:udstilling|klub)$/i.test(e.type?.trim() ?? "") || /^daglig/i.test(e.name.trim()) || /^\/(?:koldinghus|fredensborg-slot|eremitageslottet)\//.test(e.url);

const saysCancelled = (s: string): boolean => /(?<!\p{L})aflyst(?!\p{L})/iu.test(s);
export const isCancelled = (e: Entry): boolean => saysCancelled(e.name);

export const matches = (e: Entry, query: string | undefined): boolean => {
  const text = fold([e.name, e.type, e.location, e.description].join(" "));
  return fold(query ?? "").split(/\s+/).every((w) => text.includes(w));
};

const MONTHS = ["januar", "februar", "marts", "april", "maj", "juni", "juli", "august", "september", "oktober", "november", "december"];
const DAYS = ["søn", "man", "tirs", "ons", "tors", "fre", "lør"];
const MONTH = `(?:${MONTHS.join("|")})(?!\\p{L})`;
const DAY = `(?:${DAYS.join("|")})dag`;
/** "22., 26. og 27. december", "13.-21. februar", "6. januar 2027": days of one month. */
const DATES = new RegExp(`(\\d{1,2}\\.?(?:\\s*(?:,|og|-|–)\\s*\\d{1,2}\\.?)*)\\s*(${MONTH})(?:\\s+(20\\d\\d))?`, "giu");
/** "Lørdage og søndage i januar og februar", "Hver søndag" */
const WEEKDAYS = new RegExp(`^(?:hver |alle )?(${DAY}(?:e|en)?(?:\\s*(?:,|og)?\\s*${DAY}(?:e|en)?)*)(?!\\p{L})(?:\\s+i\\s+(${MONTH}(?:\\s*(?:,|og)?\\s*${MONTH})*))?`, "iu");
const CLOCK = "(\\d{1,2})(?:[.:](\\d\\d))?";
const TIMES = new RegExp(`(?<![\\d.:])${CLOCK}(?:\\s*(?:[-–]|til)\\s*${CLOCK})?(?![\\d:]|\\.\\d)`, "gu");
/** Where the hours begin, after the days: "kl. 11", "17.30". The number of a day ("23.") is no hour. */
const HOURS_FROM = /(?<!\p{L})kl\.?\s*\d|(?<![\d.:])\d{1,2}[.:]\d\d(?!\d)/iu;
const FILLER = /(?<!\p{L})(?:kl|og)(?!\p{L})|[\s.,|:]/giu;
/** "Lørdag den" before a day's number */
const WEEKDAY_OF = new RegExp(`(?<!\\p{L})${DAY}\\s+(?:den\\s+|d\\.\\s*)?(?=\\d)`, "giu");
const DAILY = /^(?:alle dage|hver dag|dagligt?)(?!\p{L})/iu;

const clock = (h: string | undefined, m: string | undefined): string | null => (h !== undefined && Number(h) < 24 && Number(m ?? 0) < 60 ? `${h.padStart(2, "0")}:${m ?? "00"}` : null);

/** The numbers of "11., 18. og 20.-22."; none when one of them cannot be read. */
function numbers(list: string): number[] {
  const out: number[] = [];
  for (const part of list.split(/,|og/i)) {
    const m = /^(\d{1,2})\.?(?:\s*[-–]\s*(\d{1,2})\.?)?$/.exec(part.trim());
    if (!m || Number(m[2] ?? 99) <= Number(m[1])) return [];
    for (let n = Number(m[1]); n <= Number(m[2] ?? m[1]); n++) out.push(n);
  }
  return out;
}

/** The hours of the page's words: each a start, with its end when it has one. Null when there is more than hours, such as the day of one of them. */
function hoursOf(words: string): Hours[] | null {
  const found: Hours[] = [];
  const left = words.replace(TIMES, (all, h, m, h2, m2) => {
    const [time, endTime] = [clock(h, m), clock(h2 === "24" ? "0" : h2, m2)];
    if (time === null || (h2 !== undefined && endTime === null)) return `?${all}`;
    found.push({ time, endTime });
    return " ";
  });
  if (left.replace(FILLER, "") !== "") return null;
  return found.length > 0 ? found : [{ time: null, endTime: null }];
}

/** The days the page's words name inside the calendar's span. Null when they cannot be read, or name a day outside it. */
function daysOf(said: string, { first, last }: Span): string[] | null {
  const every = (keep: (date: string) => boolean) => {
    const days: string[] = [];
    for (let d = first; d <= last; d = dayAfter(d, 1)) if (keep(d)) days.push(d);
    return days;
  };
  const read = (rest: string, days: string[]) => (rest.replace(FILLER, "") === "" ? days : null);
  if (/^udvalgte\s/i.test(said) && said.search(DATES) === -1) {
    // Some days, not said which: only the first is known, as the calendar's own first day. A weekday the page names must be its.
    const on = DAYS.findIndex((d) => new RegExp(`^udvalgte ${d}dage?(?!\\p{L})`, "iu").test(said));
    return on !== -1 && on !== weekday(first) ? null : [first];
  }
  const days: string[] = [];
  let bad = false;
  const rest = said.replace(/^udvalgte\s+\p{L}+/iu, "").replace(WEEKDAY_OF, "").replace(DATES, (_, list: string, month: string, year: string | undefined) => {
    const mm = String(MONTHS.indexOf(month.toLowerCase()) + 1).padStart(2, "0");
    const found = numbers(list).map((n) => (year ? [year] : [first.slice(0, 4), last.slice(0, 4)]).map((y) => `${y}-${mm}-${String(n).padStart(2, "0")}`).find((d) => isRealDate(d) && d >= first && d <= last));
    if (found.length === 0 || found.includes(undefined)) bad = true;
    else days.push(...(found as string[]));
    return " ";
  });
  if (bad) return null;
  // One day is the calendar's own, whatever else is said of it.
  if (first === last) return [first];
  if (days.length > 0) return read(rest, [...new Set(days)].sort());
  const daily = DAILY.exec(said);
  if (daily) return read(said.slice(daily[0].length), every(() => true));
  const m = WEEKDAYS.exec(said);
  // "Søndag kl. 13" of a series is one of them, not said which
  if (!m || !/dage|^hver |^alle /i.test(m[0])) return null;
  const on = DAYS.map((d) => new RegExp(`${d}dag`, "i").test(m[1]!));
  const months = MONTHS.map((name) => new RegExp(name, "i").test(m[2] ?? name));
  return read(said.slice(m[0].length), every((d) => on[weekday(d)]! && months[Number(d.slice(5, 7)) - 1]!));
}

/**
 * When it is held, by the words of its page («Dato»), which name the days of a series: the calendar has only its first and
 * last day. The days come first, then the hours, which are those of every day: words that give a day its own hours, or
 * except one, are not read. "undated" when the page names none and points to the ticket office. No day is ever guessed from a span.
 */
export function startsOf(words: string | null, span: Span): (Hours & { date: string })[] | "undated" | null {
  const once = span.first === span.last;
  // The doors open before it begins. A parenthesis is a remark on the one day; of a series it may name a day it is not held.
  const said = (words ?? "").replace(once ? /\([^)]*\)/g : /\(\s*dør[^)]*\)/gi, " ").split("|").filter((p) => !/^\s*døre/i.test(p)).join("|").replace(/\s+/g, " ").trim();
  if (!once && (said === "" || /billetsalg/i.test(said))) return "undated";
  const at = said.search(HOURS_FROM);
  const days = daysOf(at === -1 ? said : said.slice(0, at), span);
  // Hours the page words in another way are, of one day, only unknown.
  const hours = days && (hoursOf(at === -1 ? "" : said.slice(at)) ?? (once ? [{ time: null, endTime: null }] : null));
  return hours && days.length > 0 ? days.flatMap((date) => hours.map((h) => ({ date, ...h }))) : null;
}

/** Held every day for months on end: the ordinary visit, whatever the calendar calls it. */
const isEveryDay = (words: string | null, { first, last }: Span): boolean => DAILY.test(words ?? "") && dayAfter(first, 60) < last;

export const factOf = (p: Page, label: string): string | null => line(p.facts.find((f) => f.label === label)?.text);

/** Only for the club's members: the page then says so, or has no price but theirs. */
export const isForMembers = (p: Page): boolean => p.facts.some((f) => /kun for (?:klub|medlemmer)/i.test(f.text)) || /^gratis for (?:klub|medlemmer)[^|]*$/i.test(factOf(p, "Pris") ?? "");

/** The price for everyone is the first the page gives. «Alm. entrébillet» and «30 kr. + entré» stay words: the page does not say what the entrance is. */
export function priceOf(words: string | null): Pick<Row, "priceDKK" | "free" | "priceText"> {
  const parts = (words ?? "").split("|").map((s) => s.trim()).filter(Boolean);
  const first = parts[0]?.replace(/\([^)]*\)/g, "").trim() ?? "";
  const free = /^(?:gratis|gratis adgang|fri entré)\.?$/i.test(first) || null;
  const kroner = /^(\d[\d.]*) kr\.?$/i.exec(first);
  return { priceDKK: free ? 0 : kroner && Number(kroner[1]!.replaceAll(".", "")), free, priceText: parts.join(", ") || null };
}

/** The event's rows, one per start; "out" when it is for members, in another town or held every day, null when its days cannot be read. */
export function toRows(e: Entry, span: Span, p: Page): Row[] | "undated" | "out" | null {
  const own = inCity("kbh", p.postcode);
  const words = factOf(p, "Dato");
  if (own === false || isForMembers(p) || isEveryDay(words, span)) return "out";
  const starts = own && line(e.name) ? startsOf(words, span) : null;
  if (starts === null || starts === "undated") return starts;
  const facts = ["Lokation", "Varighed", "Sprog", "Adgang"].flatMap((label) => factOf(p, label)?.replaceAll(" | ", ", ").replace(/^/, `${label}: `) ?? []);
  return starts.map((s) => ({
    id: [pageOf(e.url)!.slug, s.date, s.time?.replace(":", "")].filter(Boolean).join("-"),
    title: line(e.name)!,
    type: line(e.type),
    ...s,
    venue: line(e.location) ?? line(p.street)!,
    // "Christiansborg Slot - Prins Jørgens Gård 5": the castle, then its street
    address: `${line(p.street)!.split(" - ").at(-1)}, ${p.postcode} ${p.town}`,
    area: "kbh",
    ...priceOf(factOf(p, "Pris")),
    soldOut: e.isSoldOut || null,
    cancelled: isCancelled(e) || saysCancelled(words ?? ""),
    url: `${ORIGIN}${e.url}`,
    ticketUrl: p.ticket && `${ORIGIN}${p.ticket}`,
    description: [line(e.description) ?? line(p.lead), ...facts].filter(Boolean).join("\n") || null,
  }));
}
