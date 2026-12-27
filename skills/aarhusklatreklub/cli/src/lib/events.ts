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

const MONTHS = "januar|februar|marts|april|maj|juni|juli|august|september|oktober|november|december";
/** "26. marts", "5. og" before "12. februar", "13. til" before "24. januar", "5/2" */
const DAY = new RegExp(`(\\d{1,2})\\.(?=\\s*(?:(?:,|og|-|–|til)\\s*\\d{1,2}\\.\\s*)*(${MONTHS}))|(\\d{1,2})/(\\d{1,2})`, "giu");
const UNTIL = new RegExp(`^\\s*(?:${MONTHS})?\\s*(?:-|–|til(?: og med)?)\\s*(?:den\\s+|d\\.\\s*)?$`, "iu");
const NOT = /(?<!\p{L})(?:undtag\p{L}*|aflyst|aflyses|ingen|ikke|lukket|udgår)(?!\p{L})/iu;
/**
 * The days the front page says there is no open Friday, each from and to, MM-DD: "Åben fredag er aflyst den 26. marts",
 * "undtagelser: 5/2 og 12/2". The page promises to announce them there, in the part about the open Friday or another one.
 */
export function daysOff(parts: string[][]): [string, string][] {
  const about = parts.flatMap((lines) => (OPEN.test(lines[0] ?? "") ? lines : lines.filter((l) => /åbe(?:n|t) fredag/i.test(l))));
  return about.flatMap((l) => l.split(/(?<=[.!?])\s+(?=\p{Lu})/u)).filter((s) => NOT.test(s)).flatMap((s) => {
    const off: [string, string][] = [];
    let end = 0;
    for (const m of s.matchAll(DAY)) {
      const month = m[2] ? MONTHS.split("|").indexOf(m[2].toLowerCase()) + 1 : Number(m[4]);
      const day = `${String(month).padStart(2, "0")}-${(m[1] ?? m[3]!).padStart(2, "0")}`;
      if (off.length && UNTIL.test(s.slice(end, m.index))) off.at(-1)![1] = day;
      else off.push([day, day]);
      end = m.index + m[0].length;
    }
    return off;
  });
}
/** Whether a day is one of them; a period may go over New Year. */
export const isOff = (off: [string, string][], date: string): boolean => {
  const day = date.slice(5);
  return off.some(([from, to]) => (from <= to ? from <= day && day <= to : from <= day || day <= to));
};
/** Whether the calendar has a closing day that takes in the date. One that ends at midnight ends the day before. */
export const isClosed = (entries: Entry[], date: string): boolean =>
  entries.some((e) => {
    const [from, to] = [momentOf(e.start), momentOf(e.end)];
    return e.isClosingDay && !!from && from.date <= date && (date === from.date || (!!to && (date < to.date || (date === to.date && to.time !== "00:00"))));
  });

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
