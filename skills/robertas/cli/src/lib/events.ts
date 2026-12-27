// Pure helpers that turn an event of the house's calendar, with its post's text, into the command's row.

/** The pause between two requests. Tests change it. */
export const timing = { pauseMs: 500 };

type Text = string | null | undefined;
export type Entry = { id: string; title: string; start: string; end?: Text; link: string };
export type Post = { id: number; acf: { event_description?: Text; event_recurring_event_days: string[] | string | boolean | null; booking_link?: Text } };

export type Row = {
  id: string;
  title: string;
  date: string;
  time: string | null;
  endTime: string | null;
  venue: "Roberta's Society";
  address: "Møllegade 3A, 8000 Aarhus C";
  area: "aarhus";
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

export const addDays = (day: string, n: number): string => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const NAMED: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
/** WordPress text with its entities (&#8217;, &amp;) turned back into characters. */
const decode = (s: string): string => s.replace(/&(?:#(\d+)|([a-z]+));/gi, (m, n: string, name: string) => (n ? String.fromCodePoint(Number(n)) : (NAMED[name.toLowerCase()] ?? m)));

const linesOf = (text: Text): string[] => decode(text ?? "").split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);

// A status put before or after the title: "UDSOLGT – Fælles Nytår", "Quiz-aften (AFLYST)".
const WORD = String.raw`(udsolgt|aflyst|udskudt)(?!\p{L})`;
const LEADING = new RegExp(String.raw`^[(\[]?\s*${WORD}\s*(?:[)\]]\s*[-–—:!|]*|[-–—:!|]+)\s*`, "iu");
const TRAILING = new RegExp(String.raw`(?:\s*[-–—:|]\s*|\s*[(\[]\s*)${WORD}\s*[)\]!.]*\s*$`, "iu");

/** The title without its status word, and the status it gave. */
export function statusOf(raw: string): { title: string; soldOut: true | null; cancelled: boolean } {
  const m = LEADING.exec(raw) ?? TRAILING.exec(raw);
  if (!m) return { title: raw, soldOut: null, cancelled: false };
  const soldOut = /^udsolgt/i.test(m[1]!);
  return { title: (raw.slice(0, m.index) + raw.slice(m.index + m[0].length)).trim(), soldOut: soldOut || null, cancelled: !soldOut };
}

/** "2026-12-29T20:00" as its day and clock; null without a real day. Midnight is what a start left empty gives. */
export function startOf(at: Text): { date: string; time: string | null } | null {
  const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/.exec(at ?? "");
  if (!m || !isRealDate(m[1]!)) return null;
  return { date: m[1]!, time: m[2] && m[2] !== "00:00" ? m[2] : null };
}

const FREE = /(?:fri|gratis) entr[ée]|(?<!\p{L})(?:det|den|event(?:et)?|arrangementet|koncerten|aftenen|deltagelse|pris:?) (?:er )?(?:helt )?gratis|gratis at deltage|koster ingenting|gratis (?:[\p{L}-]+ )?[\p{L}-]*koncert/iu;
// The amount has a word for a price before it: a text also tells of the breakfast at 119 kr. and the glass of wine at 49 kr.
const PRICE = /(?<!\p{L})(?:(?:billet)?pris(?:en)?|billet(?:ter)?|entr[ée]|det koster)(?::| er)*( fra)?\s*(?:kr\.?\s*([\d.]+)|([\d.]+)\s*(?:,-|kr|dkk))/iu;

/** What the event's own words say it costs; null when they do not say. */
export function priceOf(words: string): Pick<Row, "priceDKK" | "free" | "priceText"> {
  if (FREE.test(words)) return { priceDKK: 0, free: true, priceText: "Gratis" };
  const m = PRICE.exec(words);
  const amount = Number((m?.[2] ?? m?.[3])?.replace(/\./g, ""));
  return amount > 0 ? { priceDKK: amount, free: false, priceText: `${m![1] ? "Fra " : ""}${amount} kr.` } : { priceDKK: null, free: null, priceText: null };
}

/** On most days of the week, so a standing offer and no event: breakfast, the games, Wine O'Clock, Mystery hour, the dinners Tuesday to Saturday. */
export const isDaily = (post: Post): boolean => Array.isArray(post.acf.event_recurring_event_days) && post.acf.event_recurring_event_days.length >= 5;

// The house, or a room of it, closed for a private party.
const CLOSED = /(?<!\p{L})(?:lukket|private? (?:arrangement|selskab|fest))(?!\p{L})/iu;
export const isClosed = (e: Entry): boolean => CLOSED.test(decode(e.title));

/** One event as a row; null for one with no readable day or title, which the command counts as unreadable. */
export function toRow(e: Entry, post: Post): Row | null {
  const start = startOf(e.start);
  const { title, ...status } = statusOf(decode(e.title).replace(/\s+/g, " ").trim());
  if (!start || !title) return null;
  const text = linesOf(post.acf.event_description);
  const booking = post.acf.booking_link ?? "";
  return {
    id: e.id.replace("|", "-"),
    title,
    ...start,
    endTime: start.time && e.end && e.end !== e.start ? (startOf(e.end)?.time ?? null) : null,
    venue: "Roberta's Society",
    address: "Møllegade 3A, 8000 Aarhus C",
    area: "aarhus",
    ...priceOf([title, ...text].join("\n")),
    ...status,
    // the calendar's own link to one day of an event that repeats
    url: e.id.includes("|") ? `${e.link}?startdate=${start.date}` : e.link,
    ticketUrl: booking.startsWith("https://") ? booking : null,
    description: text.join("\n") || null,
  };
}
