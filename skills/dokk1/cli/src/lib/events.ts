// Pure helpers that read Dokk1's calendar, a Drupal list of server-rendered pages, into the command's rows.

export const ORIGIN = "https://dokk1.dk";
export const VENUE = "Dokk1";
export const ADDRESS = "Hack Kampmanns Plads 2, 8000 Aarhus C";

/** About one request a second. */
export const timing = { pauseMs: 900 };
/** The list shows 20 a page; an event lists all its dates, so a long period has many pages. */
export const MAX_PAGES = 40;

/** One item of the list: an event on one of its dates, with all its dates' texts. */
export type Item = {
  id: string;
  from: string;
  to: string;
  title: string;
  url: string;
  categories: string | null;
  teaser: string | null;
  dates: string[];
  dateIds: string[];
};
export type About = { label: string | null; value: string | null; link: string | null };

export type Row = {
  id: string;
  title: string;
  date: string;
  time: string;
  endTime: string | null;
  venue: string;
  address: string;
  area: "aarhus";
  categories: string[];
  priceDKK: number | null;
  free: boolean | null;
  priceText: string | null;
  soldOut: boolean;
  cancelled: boolean;
  url: string;
  ticketUrl: string | null;
  description: string | null;
};

export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const MONTHS = ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
const days = (a: string, b: string) => Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000;

/**
 * A date's text, "Ons. 8. jul. | 10:00 - 12:00", as a day and hours. The text has no year: it is the year that puts the
 * day nearest `near`, the item's `data-from-time`, which is the start in UTC and so may be the day before.
 */
export function whenOf(text: string, near: string): { date: string; time: string; endTime: string | null } | null {
  const m = /(\d{1,2})\. ?(\p{L}{3})\p{L}*\.?\s*\|\s*(\d{1,2})[:.](\d\d)(?:\s*[-–]\s*(\d{1,2})[:.](\d\d))?/u.exec(text);
  const month = m ? MONTHS.indexOf(m[2]!.toLowerCase()) : -1;
  if (!m || month < 0 || !isRealDate(near)) return null;
  const year = Number(near.slice(0, 4));
  const date = [year - 1, year, year + 1]
    .map((y) => `${y}-${String(month + 1).padStart(2, "0")}-${m[1]!.padStart(2, "0")}`)
    .find((d) => isRealDate(d) && days(d, near) <= 1);
  if (!date) return null;
  const at = (h: string, min: string) => `${h.padStart(2, "0")}:${min}`;
  return { date, time: at(m[3]!, m[4]!), endTime: m[5] ? at(m[5], m[6]!) : null };
}

export const categoriesOf = (text: string | null): string[] => (text ?? "").split(/\s*,\s*/).map((c) => c.trim()).filter(Boolean);

/**
 * What is not an event one turns up to at a time: an exhibition (open all day for weeks; the list gives it a span of
 * days) and what is for daycares and school classes.
 */
export const isLeftOut = (item: Item): boolean =>
  item.from !== item.to || categoriesOf(item.categories).some((c) => /^(?:udstilling|dagtilbud|skole)$/i.test(c));

/** A title the calendar marks "Aflyst: Lyt i mørket". */
const CANCELLED = /^aflyst\s*[:!-]\s*/i;

/**
 * The item's row, or null when its date's text cannot be read. The list shows every item the text of the event's first
 * date: the item's own date is the hidden text with its id.
 */
export function rowOf(item: Item): Row | null {
  const own = item.dates[item.dateIds.indexOf(item.id)];
  const when = own ? whenOf(own, item.from) : null;
  if (!when) return null;
  return {
    id: item.id,
    title: item.title.replace(CANCELLED, "").trim(),
    ...when,
    venue: VENUE,
    address: ADDRESS,
    area: "aarhus",
    categories: categoriesOf(item.categories),
    priceDKK: null,
    free: null,
    priceText: null,
    soldOut: false,
    cancelled: CANCELLED.test(item.title),
    url: new URL(item.url, ORIGIN).href,
    ticketUrl: null,
    // "… Så er strikkecaféen måske noget for dig. ...": the list cuts the text short.
    description: item.teaser?.replace(/\s*\.\.\.$/, "").trim() || null,
  };
}

/** What an event's own page adds: "Pris: Gratis" or "20,-", the link of "Bestil billet", and its whole text. */
export function aboutOf(about: About[], text: string[] | null): Pick<Row, "priceDKK" | "free" | "priceText" | "soldOut" | "ticketUrl"> & { description: string | null } {
  const value = (label: RegExp) => about.find((a) => label.test(a.label ?? ""));
  const price = value(/^pris$/i)?.value ?? null;
  const kr = price ? /(\d{1,5})(?:[.,]\d\d)?\s*(?:,-|kr)/i.exec(price)?.[1] : undefined;
  const free = price ? /gratis|fri entré/i.test(price) || (kr !== undefined && Number(kr) === 0) : null;
  const ticket = value(/billet|tilmeld/i);
  return {
    priceText: price,
    free,
    priceDKK: free ? 0 : kr !== undefined ? Number(kr) : null,
    soldOut: about.some((a) => /udsolgt|fuldt booket/i.test(`${a.label} ${a.value}`)),
    ticketUrl: ticket?.link ? new URL(ticket.link, ORIGIN).href : null,
    description: text && text.length > 0 ? text.join("\n") : null,
  };
}

/** The site shows its default list from today when nothing matches a period: an item that ended before `from` says so. */
export const ignoredPeriod = (items: Item[], from: string): boolean => items.some((i) => isRealDate(i.to) && days(i.to, from) > 1 && i.to < from);
