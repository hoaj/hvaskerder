// Pure helpers that turn a date in Den Hirschsprungske Samling's list, and the event's own page, into the command's row.

export const ORIGIN = "https://www.hirschsprung.dk";
/** The pause before each event's page. Tests change it. */
export const timing = { pauseMs: 1000 };

export type Entry = { url: string; tag: string | null; title: string; when: string | null };
export type Page = { lines: string[]; ticket: string | null; place: { venue: string; address: string } };
export type When = { date: string; time: string | null; endTime: string | null };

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
const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

export const slugOf = (url: string): string | null => /^\/det-sker\/([^/?#]+)$/.exec(url)?.[1] ?? null;

const MONTHS = ["januar", "februar", "marts", "april", "maj", "juni", "juli", "august", "september", "oktober", "november", "december"];
const clock = (s: string) => s.replace(".", ":").padStart(5, "0");

/** "3. januar 2027, 14.00 - 14.45", now and then with no end; a day with no hour has none. */
export function whenOf(words: string | null): When | null {
  const m = /^(\d{1,2})\. (\p{L}+) (\d{4})(?:, (\d{1,2}\.\d\d)(?: - (\d{1,2}\.\d\d))?)?$/u.exec(words ?? "");
  const date = m && `${m[3]}-${String(MONTHS.indexOf(m[2]!.toLowerCase()) + 1).padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return date && isRealDate(date) ? { date, time: m[4] ? clock(m[4]) : null, endTime: m[5] ? clock(m[5]) : null } : null;
}

export const isCancelled = (e: Entry): boolean => /(?<!\p{L})aflyst(?!\p{L})/iu.test(e.title);
export const matches = (e: Entry, query: string | undefined): boolean => {
  const text = fold(`${e.title} ${e.tag ?? ""}`);
  return fold(query ?? "").split(/\s+/).every((w) => text.includes(w));
};

/** The name and address in the page's foot: the line before the postcode's is the street. */
export function addressOf(contact: string[]): Page["place"] | null {
  const at = contact.findIndex((l) => /^\d{4} \p{L}/u.test(l));
  return at < 2 ? null : { venue: contact[0]!, address: `${contact[at - 1]}, ${contact[at]}` };
}

/** Only for those who hold a year's ticket. */
export const isForMembers = (p: Page): boolean => p.lines.some((l) => /kun for (?:årskort|medlemmer)/i.test(l));

/**
 * What the page says it costs. A price in kroner is `priceDKK` only when it is all one pays: "Entré til museet, herudover:
 * Alm. billet 75 kr." stays words, and so does "Normal entrébillet til museet", as the page does not say what that is.
 */
export function priceOf(lines: string[]): Pick<Row, "priceDKK" | "free" | "priceText"> {
  for (const l of lines) {
    const said = /(?<!\p{L})(?:Pris: |(?=Entré til museet, herudover:))(.+)$/u.exec(l)?.[1]?.trim();
    const kroner = /\+|ud ?over/i.test(said ?? "") ? null : /^(?:Alm\. billet )?(\d+) kr(?!\p{L})/iu.exec(said ?? "");
    const free = /^gratis\.?$/i.test(said ?? "");
    if (said && !free) return { priceDKK: kroner && Number(kroner[1]), free: null, priceText: said };
    if (free || /(?:arrangementet|omvisningen|foredraget|workshoppen) er gratis(?:[.!]|$)/i.test(l)) return { priceDKK: 0, free: true, priceText: "Gratis" };
  }
  return { priceDKK: null, free: null, priceText: null };
}

export function toRow(e: Entry, when: When, p: Page): Row {
  const slug = slugOf(e.url)!;
  return {
    // one page has every date of a tour
    id: [slug, when.date, when.time?.replace(":", "")].filter(Boolean).join("-"),
    title: e.title,
    type: e.tag,
    ...when,
    venue: p.place.venue,
    address: p.place.address,
    area: "kbh",
    ...priceOf(p.lines),
    soldOut: /(?<!\p{L})udsolgt(?!\p{L})/iu.test(e.title) || p.lines.some((l) => /^udsolgt[.!]?$/i.test(l)) || null,
    cancelled: isCancelled(e),
    url: `${ORIGIN}${e.url}`,
    ticketUrl: p.ticket,
    description: p.lines.join("\n") || null,
  };
}
