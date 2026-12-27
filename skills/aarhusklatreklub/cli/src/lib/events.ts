// Pure helpers that turn the club's calendar, and what its front page says of an open Friday, into the command's rows.

export const FRONT_PAGE = "https://www.aarhusklatreklub.dk";
/** The calendar holds everything the club does: teams, courses, school visits, the host's hours. Only this one is for anyone. */
const OPEN = /^\s*åbe(?:n|t) fredag(?!\p{L})/iu;

/** An entry of the calendar. Its hours are Copenhagen's. */
export type Entry = { title: string; start: string; end: string; calendarEventTimeID: number; allDay: boolean; isClosingDay: boolean };
/** What the front page says of an open Friday, a line for each paragraph, its heading left out. */
export type Open = string[];

export type Row = {
  id: string;
  title: string;
  date: string;
  time: string | null;
  endTime: string | null;
  venue: string;
  address: string;
  area: "aarhus";
  priceDKK: number | null;
  free: false | null;
  priceText: string | null;
  soldOut: null;
  cancelled: false;
  url: string;
  ticketUrl: null;
  description: string;
};

export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const START = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/;
/** The day and the hour of `2027-01-08T16:00`; null for any other text. */
export function momentOf(text: string): { date: string; time: string } | null {
  const m = START.exec(text);
  return m && isRealDate(m[1]!) ? { date: m[1]!, time: m[2]! } : null;
}

export const isOpenFriday = (e: Entry): boolean => OPEN.test(e.title) && !/aflyst|lukket/i.test(e.title);
/** The lines of the front page's part about the open Friday; null when no part has it as its heading. */
export function openOf(parts: string[][]): Open | null {
  const part = parts.find((lines) => OPEN.test(lines[0] ?? "") && lines.length > 1);
  return part ? part.slice(1) : null;
}

/**
 * Whether the front page excepts the day: "undtagelser, herunder juli og juleferien". The calendar has a Friday for every
 * week, July's too. The Christmas holiday is the schools', about 22 December to 2 January.
 */
export function isExcepted(open: Open, date: string): boolean {
  const except = /undtag[^).]*/i.exec(open.join(" "))?.[0] ?? "";
  const day = date.slice(5);
  return (/(?<!\p{L})juli(?!\p{L})/iu.test(except) && day.startsWith("07-")) || (/(?<!\p{L})jule?(?:n|ferien?)(?!\p{L})/iu.test(except) && (day >= "12-22" || day <= "01-02"));
}

/** An open Friday as a row; null when its start cannot be read. */
export function toRow(e: Entry, open: Open): Row | null {
  const start = momentOf(e.start);
  if (!start) return null;
  const priceText = open.join(" ").match(/[^.]*(?:koster|pris)\D{0,20}\d+ kr\.?[^.]*\.?/i)?.[0].trim() ?? null;
  const price = /(\d+) kr/.exec(priceText ?? "");
  return {
    id: String(e.calendarEventTimeID),
    title: "Åben fredag: klatring og bouldering",
    date: start.date,
    time: e.allDay ? null : start.time,
    endTime: e.allDay ? null : (momentOf(e.end)?.time ?? null),
    venue: "Aarhus Klatreklub",
    address: "Karen Blixens Boulevard 27E, 8220 Brabrand",
    area: "aarhus",
    priceDKK: price ? Number(price[1]) : null,
    free: price ? false : null,
    priceText,
    soldOut: null,
    // a Friday that is off is not in the calendar
    cancelled: false,
    url: `${FRONT_PAGE}/`,
    ticketUrl: null,
    description: open.join("\n"),
  };
}
