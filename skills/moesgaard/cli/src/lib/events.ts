// Pure helpers that turn a showing in the museum's calendar feed into the command's row.

const ORIGIN = "https://moesgaardmuseum.dk";

type Text = string | null | undefined;
export type Entry = {
  event: { id: string; title: string; description?: Text; type?: Text; url: string; cta_url?: Text };
  event_date: { id: string; start_date: string; end_date?: Text; tag?: Text };
};

export type Row = {
  id: string;
  eventId: string;
  title: string;
  type: string | null;
  date: string;
  time: string | null;
  endTime: string | null;
  venue: "Moesgaard Museum";
  address: "Moesgård Allé 15, 8270 Højbjerg";
  area: "aarhus";
  priceDKK: number | null;
  free: boolean | null;
  priceText: string | null;
  ageFrom: number | null;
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

const NAMED: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
const decode = (s: string): string => s.replace(/&(?:#(\d+)|([a-z]+));/gi, (m, n: string, name: string) => (n ? String.fromCodePoint(Number(n)) : (NAMED[name] ?? m)));

/** The text's lines. An inline tag may split a word ("k<span>ø</span>be"), so only a block or a break ends a line. */
export const lines = (html: Text): string[] =>
  decode((html ?? "").replace(/\s+/g, " ").replace(/<(?:br|\/?(?:p|div|li|ul|ol|h\d))\b[^>]*>/gi, "\n").replace(/<[^>]*>/g, ""))
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

/** The line "Pris: 150 kr. for voksne, 100 kr. for børn og unge under 18 år." The members' price is a line of its own ("Pris for Klub Moesgaard medlemmer: 100 kr."). */
export function priceOf(text: string[]): Pick<Row, "priceDKK" | "free" | "priceText" | "ageFrom"> {
  const line = text.map((l) => /^Pris\s*:\s*(.+)$/i.exec(l)?.[1]).find(Boolean);
  const age = /Aldersgrænse\s*:?\s*(?:fra\s*)?(\d+)\s*år/i.exec(text.join("\n"))?.[1];
  const ageFrom = age ? Number(age) : null;
  if (!line) return { priceDKK: null, free: null, priceText: null, ageFrom };
  const said = line.replace(/\s*Aldersgrænse.*$/i, "").replace(/(?<!kr)\.$/i, "");
  if (/^(?:gratis|fri (?:entr[ée]|adgang))(?: for alle)?$/i.test(said)) return { priceDKK: 0, free: true, priceText: said, ageFrom };
  // the highest is the adults'
  const amounts = [...said.matchAll(/(\d+(?:\.\d{3})*)(?:,\d{2})?\s*(?:kr|,-)/gi)].map((m) => Number(m[1]!.replace(/\./g, "")));
  // "Husk at billetten til den guidede tur ikke inkluderer entré."
  const entry = text.some((l) => /billet.*ikke inkluderer entr[ée]/i.test(l)) ? " (entré ikke inkluderet)" : "";
  return { priceDKK: amounts.length ? Math.max(...amounts) : null, free: amounts.length ? false : null, priceText: said + entry, ageFrom };
}

/** Whether a title already says that it is a tour. */
const TOUR = /(?:tur|tour|visning)(?!\p{L})/iu;

/** One showing as a row; null when its start or title cannot be read, which the command counts as unreadable. */
export function toRow({ event, event_date }: Entry): Row | null {
  const start = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(event_date.start_date);
  const name = event.title.trim();
  if (!start || !isRealDate(start[1]!) || !name) return null;
  const type = event.type?.split(":").at(-1) || null;
  const text = lines(event.description);
  const status = `${name} ${event_date.tag ?? ""}`;
  return {
    id: event_date.id,
    eventId: event.id,
    // a tour is called by its exhibition alone ("Maya"): the calendar page has "Guidet tur" above it
    title: type === "guided_tour" && !TOUR.test(name) ? `Guidet tur: ${name}` : name,
    type,
    date: start[1]!,
    // midnight stands for no time
    time: start[2] === "00:00" ? null : start[2]!,
    endTime: (event_date.end_date?.startsWith(start[1]!) && event_date.end_date.slice(11, 16)) || null,
    venue: "Moesgaard Museum",
    address: "Moesgård Allé 15, 8270 Højbjerg",
    area: "aarhus",
    ...priceOf(text),
    soldOut: /(?<!\p{L})udsolgt(?!\p{L})/iu.test(status) || null,
    cancelled: /(?<!\p{L})(?:aflyst|udskudt)(?!\p{L})/iu.test(status),
    url: new URL(event.url, ORIGIN).href,
    ticketUrl: event.cta_url?.startsWith("https://") ? event.cta_url : null,
    description: text.join("\n") || null,
  };
}

/** A journey abroad that the museum sells with a travel agency, dated by its departure. */
const JOURNEY = /^rejse til(?!\p{L})/iu;
/** Copenhagen's clock: none of the day's showings has begun. */
const EARLY = "06:00";

/** `now`: Copenhagen's, "2026-12-27 03:05". `truncated`: showings of the period may be in a page that was not read. */
export type Selection = { now: string; from: string; to: string; includeCancelled: boolean; limit: number; truncated: boolean };

export function selectEvents(entries: readonly Entry[], sel: Selection) {
  const rows: Row[] = [];
  let unreadable = 0;
  for (const e of entries) {
    const row = toRow(e);
    // a showing with a readable date outside the period says nothing about it
    const date = e.event_date.start_date.slice(0, 10);
    if (isRealDate(date) && (date < sel.from || date > sel.to)) continue;
    if (!row) unreadable++;
    else if (!JOURNEY.test(row.title) && (sel.includeCancelled || !row.cancelled)) rows.push(row);
  }
  rows.sort((a, b) => `${a.date} ${a.time ?? "99:99"}`.localeCompare(`${b.date} ${b.time ?? "99:99"}`));
  const [today, time] = [sel.now.slice(0, 10), sel.now.slice(11, 16)];
  return {
    source: "Moesgaard Museum (moesgaardmuseum.dk)",
    total: rows.length,
    // The feed begins with today, and may drop what has begun. One with nothing at all looks the same as one that failed.
    complete: (sel.from > today || (sel.from === today && time < EARLY)) && !sel.truncated && unreadable === 0 && rows.length <= sel.limit && entries.length > 0,
    unreadable,
    events: rows.slice(0, sel.limit),
  };
}
