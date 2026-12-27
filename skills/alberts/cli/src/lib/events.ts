// Pure helpers that turn the bar's stand-up page into the command's rows: the shows its ld+json lists, without those in a
// break, which only the page's text tells of.

export const PAGE_URL = "https://albertsbar.dk/stand-up/";

type Text = string | null | undefined;
export type Entry = {
  "@type": string | string[];
  name?: Text;
  description?: Text;
  startDate?: Text;
  endDate?: Text;
  eventStatus?: Text;
  url?: Text;
  offers?: { price?: string | number | null; availability?: Text } | null;
  geo?: { latitude: number; longitude: number } | null;
};

export type Row = {
  id: string;
  title: string;
  date: string;
  time: string;
  endTime: string | null;
  venue: "Alberts";
  address: "Store Torv 3, 8000 Aarhus C";
  area: "aarhus";
  point: { lat: number; lng: number } | null;
  priceDKK: number | null;
  free: boolean | null;
  priceText: string | null;
  soldOut: true | null;
  cancelled: boolean;
  url: string;
  ticketUrl: null;
  description: string | null;
};

export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export const isShow = (e: Entry): boolean => [e["@type"]].flat().some((t) => t.endsWith("Event"));

/** "2027-01-04T20:00:00+01:00" as "2027-01-04 20:00" in Copenhagen; null when it is no time. */
const clock = (at: Text): string | null => {
  const d = new Date(at ?? "");
  return Number.isNaN(d.getTime()) ? null : d.toLocaleString("sv-SE", { timeZone: "Europe/Copenhagen" }).slice(0, 16);
};

/** One show as a row; null for one with no name or readable start, which the command counts as unreadable. */
export function toRow(e: Entry, point: Row["point"] = null): Row | null {
  const title = (e.name ?? "").replace(/\s+[–-]\s+Alberts.*$/, "").trim();
  const start = clock(e.startDate);
  if (!title || !start) return null;
  const [date, time] = start.split(" ") as [string, string];
  const price = Number(e.offers?.price ?? NaN);
  const priced = Number.isFinite(price);
  return {
    // The page gives a show no id. There is one stage, so its start is its own.
    id: `${date}-${time.replace(":", "")}`,
    title,
    date,
    time,
    endTime: clock(e.endDate)?.slice(11) ?? null,
    venue: "Alberts",
    address: "Store Torv 3, 8000 Aarhus C",
    area: "aarhus",
    point,
    priceDKK: priced ? price : null,
    free: priced ? price === 0 : null,
    priceText: priced ? (price === 0 ? "Gratis entré" : `${price} kr.`) : null,
    soldOut: /SoldOut/.test(e.offers?.availability ?? "") || null,
    cancelled: /Cancelled|Postponed/.test(e.eventStatus ?? ""),
    url: e.url?.startsWith("https://") ? e.url : PAGE_URL,
    ticketUrl: null,
    description: e.description || null,
  };
}

const MONTHS = ["januar", "februar", "marts", "april", "maj", "juni", "juli", "august", "september", "oktober", "november", "december"];
const WEEKDAYS = ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"];
const DAY = String.raw`(?:(${WEEKDAYS.join("|")})\s+)?(?:den\s+|d\.\s*)?(\d{1,2})\.\s*(${MONTHS.join("|")})(?!\p{L})(?:\s+(\d{4}))?`;
/** "sidste gang tirsdag 22. december – vi er tilbage mandag 4. januar", as the bar writes it. */
const BREAK = new RegExp(String.raw`sidste gang\s+${DAY}\s*[–—,-]\s*(?:og\s+)?(?:vi er\s+)?tilbage\s+(?:igen\s+)?${DAY}`, "giu");
/** Any month, with its year when it has one, and any day of one: "i februar", "4 January", "24. dec.", "24/12". */
const ANY_DAY = new RegExp(
  String.raw`(?<!\p{L})(?:${MONTHS.join("|")}|january|february|march|june|july|october)(?!\p{L})(?:\s+(\d{4}))?|\d{1,2}(?:\.|st|nd|rd|th)?\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|o[kc]t|nov|dec)(?!\p{L})|\d{1,2}/\d{1,2}(?!\d)`,
  "giu",
);
const CLOSED = /(?<!\p{L})(?:lukket|aflyst|aflyses|udskudt|closed|cancelled|postponed)(?!\p{L})/iu;
const PAUSE = /ferie|(?<!\p{L})(?:pause|break|holiday)(?!\p{L})/iu;

/** The day meant by "tirsdag 22. december": without a year the one nearest today. Null when it is no such weekday. */
function dayOf([weekday, day, month, year]: (string | undefined)[], today: string): string | null {
  const away = (d: string) => Math.abs(Date.parse(d) - Date.parse(today));
  const now = Number(today.slice(0, 4));
  const date = (year ? [Number(year)] : [now - 1, now, now + 1])
    .map((y) => `${y}-${String(MONTHS.indexOf(month!.toLowerCase()) + 1).padStart(2, "0")}-${day!.padStart(2, "0")}`)
    .filter(isRealDate)
    .sort((a, b) => away(a) - away(b))[0];
  return date && (!weekday || WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()] === weekday.toLowerCase()) ? date : null;
}

/** No show after `last` and before `back`; `english` says which shows, null all of them. */
export type Break = { english: boolean | null; last: string; back: string };

/**
 * What the page's text says of a break. `notices` are its own words. `unclear` is true when a line names a day, or says
 * closed or cancelled, in words not understood here: then any of the shows may be off.
 */
export function breaksOf(lines: readonly string[], today: string): { breaks: Break[]; notices: string[]; unclear: boolean } {
  const breaks: Break[] = [];
  const notices: string[] = [];
  let unclear = false;
  let pause = false;
  for (const line of lines) {
    let bad = false;
    let from = 0;
    const found = [...line.matchAll(BREAK)];
    for (const m of found) {
      const shows = line.slice(from, m.index);
      from = m.index + m[0].length;
      const [last, back] = [dayOf(m.slice(1, 5), today), dayOf(m.slice(5, 9), today)];
      const [danish, english] = [/dansk|danish/i.test(shows), /engelsk|english/i.test(shows)];
      if (last && back && last < back) breaks.push({ english: danish === english ? null : english, last, back });
      else bad = true;
    }
    const rest = line.replace(BREAK, " ");
    // a day of an earlier year ("siden 1. januar 2017") is history
    if (CLOSED.test(rest) || [...rest.matchAll(ANY_DAY)].some((m) => !m[1] || m[1] >= today.slice(0, 4))) bad = true;
    if (PAUSE.test(rest)) pause = true;
    if (bad) unclear = true;
    if (bad || found.length > 0 || PAUSE.test(rest)) notices.push(line);
  }
  // a heading ("Juleferie for stand-up") needs a line that says when
  return { breaks, notices, unclear: unclear || (pause && breaks.length === 0) };
}

const inBreak = (row: Row, breaks: readonly Break[]): boolean =>
  breaks.some((b) => (b.english === null || b.english === /english/i.test(row.title)) && row.date > b.last && row.date < b.back);

export type Selection = { today: string; from: string; to: string; includeCancelled: boolean; limit: number };

export function selectShows(page: { data: { "@graph": Entry[] }; lines: string[] }, sel: Selection) {
  const graph = page.data["@graph"];
  const geo = graph.find((e) => e.geo)?.geo;
  const point = geo ? { lat: geo.latitude, lng: geo.longitude } : null;
  const listed = graph.filter(isShow).map((e) => toRow(e, point));
  const { breaks, notices, unclear } = breaksOf(page.lines, sel.today);
  const due = listed.filter((r) => r !== null && r.date >= sel.from && r.date <= sel.to && !inBreak(r, breaks)) as Row[];
  // With words about a break that are not understood, a show is not given: it may be to a closed cellar.
  const unreadable = listed.filter((r) => r === null).length + (unclear ? Math.max(1, due.length) : 0);
  const rows = (unclear ? [] : due).filter((r) => sel.includeCancelled || !r.cancelled);
  rows.sort((a, b) => a.id.localeCompare(b.id));
  const lastListed = listed.reduce((d, r) => (r && r.date > d ? r.date : d), "");
  return {
    source: "Alberts (albertsbar.dk)",
    notices,
    total: rows.length,
    // The page lists about two weeks, and may drop tonight's show once it has begun.
    complete: sel.from > sel.today && sel.to <= lastListed && unreadable === 0 && rows.length <= sel.limit,
    unreadable,
    events: rows.slice(0, sel.limit),
  };
}
