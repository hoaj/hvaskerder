// Pure helpers that read Øsal Ling's half-year programme, a PDF calendar, into the command's rows.
import { inflateSync } from "node:zlib";

export const VENUE = "Øsal Ling";
export const ADDRESS = "Fredensgade 39C, 8000 Aarhus C";
export const CALENDAR = "https://www.osalling.dk/dagskalender";

/** About one request a second. */
export const timing = { pauseMs: 900 };

/** The pages of what is held every week, for its text and its price. */
export const PAGES: { page: string; title: RegExp }[] = [
  { page: "new-page-1", title: /^mandagsmeditation/i },
  { page: "abent-tempel-bogcafe", title: /^åbent tempel/i },
];

export type Row = {
  id: string;
  title: string;
  date: string;
  time: string;
  endTime: string | null;
  venue: string;
  address: string;
  area: "aarhus";
  priceDKK: number | null;
  free: boolean | null;
  priceText: string | null;
  cancelled: boolean;
  url: string;
  ticketUrl: null;
  description: string | null;
};
export type Day = { date: string; lines: string[] };

export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** The files of the programme among a page's links: "/s/Forelbig-SL-kalender-1-halvar-27-p3me.pdf". */
export const programmesOf = (links: string[]): string[] => [
  ...new Set(links.flatMap((l) => /^(?:https:\/\/www\.osalling\.dk)?\/s\/([^/?#]*(?:kalender|program)[^/?#]*\.pdf)$/i.exec(l)?.[1] ?? []).map((f) => (URL.canParse(`x:${f}`) ? decodeURIComponent(f) : f))),
];

const find = (bytes: Uint8Array, word: string, from: number): number => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).indexOf(word, from, "latin1");

/** The words a PDF's pages show, in the order they are written: `[(Mandagsmeditation)] TJ`, one byte a letter. */
export function wordsOf(bytes: Uint8Array): string[] {
  const words: string[] = [];
  for (let at = find(bytes, "stream", 0); at >= 0; at = find(bytes, "stream", at)) {
    const end = find(bytes, "endstream", at);
    if (end < 0) break;
    const start = at + "stream".length + (bytes[at + 6] === 13 ? 2 : 1);
    at = end + "endstream".length;
    let content: string;
    try {
      content = new TextDecoder("windows-1252").decode(inflateSync(bytes.subarray(start, end), { maxOutputLength: 5_000_000 }));
    } catch {
      continue; // a picture, or the file's own facts
    }
    for (const m of content.matchAll(/\[\(((?:\\.|[^\\)])*)\)\]\s*TJ/g)) {
      const word = m[1]!.replace(/\\([0-7]{3}|.)/g, (_, c: string) => (c.length === 3 ? String.fromCharCode(parseInt(c, 8)) : c)).replace(/\s+/g, " ").trim();
      if (word) words.push(word);
    }
  }
  return words;
}

const WEEKDAYS = ["Sø", "Ma", "Ti", "On", "To", "Fr", "Lø"];
const MONTHS = ["Januar", "Februar", "Marts", "April", "Maj", "Juni", "Juli", "August", "September", "Oktober", "November", "December"];

/**
 * The days of the half-year, each with what is written in it. The calendar is a year, a heading with "1. halvår", then a
 * column per month: each day's weekday and number, a week's number on Mondays, a holiday's name, what is on, and the
 * month's name last. Null unless every day of the six months is there on its own weekday, with the month it says.
 */
export function daysOf(words: string[]): Day[] | null {
  const year = words.find((w) => /^20\d\d$/.test(w));
  const half = words.map((w) => /(?<!\d)([12])\. halvår/i.exec(w)?.[1]).find(Boolean);
  if (!year || !half) return null;
  const first = half === "1" ? 0 : 6;
  const days: Day[] = [];
  let month = first - 1;
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if (WEEKDAYS.includes(w) && /^\d{1,2}$/.test(words[i + 1] ?? "")) {
      const day = Number(words[++i]);
      if (day === 1) month++;
      const date = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      if (!isRealDate(date) || new Date(`${date}T12:00:00Z`).getUTCDay() !== WEEKDAYS.indexOf(w)) return null;
      days.push({ date, lines: [] });
    } else if (MONTHS.includes(w)) {
      if (w !== MONTHS[month]) return null;
    } else if (days.length > 0 && !/^\d{1,2}$/.test(w)) days.at(-1)!.lines.push(w);
  }
  const all = Math.round((Date.UTC(Number(year), first + 6, 1) - Date.UTC(Number(year), first, 1)) / 86_400_000);
  return days.length === all && new Set(days.map((d) => d.date)).size === all ? days : null;
}

/**
 * What is not held for everyone, or is no evening of meditation or teaching: the centre's own meeting, its religious
 * festivals and rites, and Recovery Dharma, a fellowship for people recovering from an addiction.
 */
const NOT_FOR_ALL = /generalforsamling|medlemsmøde|bestyrelse|recovery|(?<!\p{L})(?:losar|vesak|puja|tsok|bøn|bønner|ritual\p{L}*|ceremoni|privat|lukket|udlejet)(?!\p{L})/iu;
/** "AFLYST: kl. 19 - 21: …": a word before the hours is the entry's own. */
const BEGINS = /^(?:aflyst\P{L}*)?(?=kl(?!\p{L}))/iu;
const EVENT = /^kl\.? ?(\d{1,2})(?:[.:](\d\d))?(?: ?[-–] ?(?:ca\.? ?)?(\d{1,2})(?:[.:](\d\d))?)? ?: ?(.+)$/i;

/** A day's rows. A line that begins with no hour carries on the one before it, or is a holiday's name. `unreadable`: hours that cannot be read. */
export function rowsOf(day: Day): { rows: Row[]; unreadable: number } {
  const entries: string[] = [];
  let unreadable = 0;
  for (const l of day.lines) {
    if (BEGINS.test(l)) entries.push(l);
    else if (entries.length > 0) entries.push(`${entries.pop()} ${l}`);
  }
  const at = (h: string, m = "00") => `${h.padStart(2, "0")}:${m}`;
  const rows = entries.flatMap((l): Row[] => {
    const m = EVENT.exec(l.replace(BEGINS, ""));
    if (!m) unreadable++;
    if (!m || NOT_FOR_ALL.test(m[5]!)) return [];
    const title = m[5]!.trim();
    const time = at(m[1]!, m[2]);
    return [
      {
        id: `${day.date}:${time}`,
        title: title.replace(/^\p{Ll}/u, (c) => c.toUpperCase()),
        date: day.date,
        time,
        endTime: m[3] ? at(m[3], m[4]) : null,
        venue: VENUE,
        address: ADDRESS,
        area: "aarhus",
        priceDKK: null,
        free: null,
        priceText: null,
        cancelled: /(?<!\p{L})aflyst(?!\p{L})/iu.test(l),
        url: CALENDAR,
        ticketUrl: null,
        description: null,
      },
    ];
  });
  return { rows, unreadable };
}

/** What a weekly evening's own page says of it: its text up to the centre's address, and "Deltagergebyr: 40 kr.". */
export function aboutOf(lines: string[]): Pick<Row, "description" | "priceDKK" | "free" | "priceText"> {
  const foot = lines.findIndex((l) => /^øsal ling|^fredensgade|@/i.test(l));
  const own = foot < 0 ? lines : lines.slice(0, foot);
  const kr = /(?:deltagergebyr|deltagerpris|pris|entré):? ?(\d{1,4}) ?kr/i.exec(own.join(" "))?.[1];
  // The page's heading is its first line. "Hver fredag kl. 16 – 18" goes too: the programme may have other hours that day.
  const text = own.slice(1).filter((l) => !/^hver \p{L}+dag(?!\p{L}).*\d/iu.test(l));
  return { description: text.join("\n") || null, priceDKK: kr ? Number(kr) : null, free: kr ? false : null, priceText: kr ? `${kr} kr.` : null };
}
