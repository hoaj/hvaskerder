// Pure helpers that turn an occurrence in the event database into the command's row.
import { CITIES, inCity } from "../../../../cities";

/** The pause between two pages. Tests change it. */
export const timing = { pauseMs: 500 };

type Text = string | null | undefined;
export type Occurrence = {
  entityId: number;
  start: string;
  end: string;
  ticketPriceRange?: Text;
  status?: Text;
  event: {
    entityId: number;
    title: string;
    excerpt?: Text;
    description?: Text;
    ticketUrl?: Text;
    publicAccess: boolean;
    organizer?: { name?: Text } | null;
    tags: string[];
    location?: { name?: Text; street?: Text; city?: Text; postalCode?: Text; coordinates?: (number | null)[] | null } | null;
  };
};

export type Row = {
  id: string;
  title: string;
  date: string;
  time: string | null;
  endTime: string | null;
  venue: string | null;
  address: string | null;
  point: { lat: number; lng: number } | null;
  area: "aarhus";
  organiser: string | null;
  tags: string[];
  priceMinDKK: number | null;
  priceMaxDKK: number | null;
  priceText: string | null;
  free: boolean | null;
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
export const dayBefore = (date: string) => new Date(Date.parse(`${date}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

const NAMED: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", hellip: "…", ndash: "–", mdash: "—", aelig: "æ", oslash: "ø", aring: "å", eacute: "é" };
/** HTML as text, a line for each of its paragraphs, its entities (&#038;) turned back into characters; null when empty. */
export function plain(html: Text): string | null {
  const text = (html ?? "")
    .replace(/<(?:br|\/p|\/div|\/li|\/h\d)\b[^>]*>/gi, "\n")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] !== "#") return NAMED[e.toLowerCase()] ?? m;
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
    });
  return text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n") || null;
}
const line = (s: Text) => plain(s)?.replace(/\n/g, " ") ?? null;

/** Date and clock in Copenhagen; null when it is no time. */
export function clock(s: string): { date: string; time: string } | null {
  const at = Date.parse(s);
  if (Number.isNaN(at) || !isRealDate(s.slice(0, 10))) return null;
  const [date, time] = new Date(at).toLocaleString("sv-SE", { timeZone: "Europe/Copenhagen" }).split(" ");
  return { date: date!, time: time!.slice(0, 5) };
}

const NUMBER = String.raw`\d{1,3}(?:\.\d{3})+|\d+`;
/** "125 kr.", "kr. 50", "100-200 kr.", "75,00 DKK". */
const AMOUNT = new RegExp(String.raw`(?<!\p{L})(?:kr|dkk)\.?\s*(${NUMBER})|(?:(${NUMBER})(?:,(?:\d{2}|-))?\s*[-–/]\s*)?(${NUMBER})(?:,(?:\d{2}|-))?\s*(?:kr|dkk)(?!\p{L})`, "giu");
/** Numbers alone: "100", "100-200", "Fra 50". */
const BARE = new RegExp(String.raw`^(?:fra\s+)?(${NUMBER})(?:,(?:\d{2}|-))?(?:\s*[-–/]\s*(${NUMBER})(?:,(?:\d{2}|-))?)?$`, "iu");

/**
 * The price from the text the organiser wrote. A bare 0 is what the form holds when nothing was written, and the
 * municipality's own page does not show it either: no price, never "free".
 */
export function priceOf(raw: Text, tags: readonly string[] = []): Pick<Row, "priceMinDKK" | "priceMaxDKK" | "priceText" | "free"> {
  const text = line(raw);
  const none = { priceMinDKK: null, priceMaxDKK: null, priceText: null, free: null };
  // the tag AarhusGuiden's own filter for free events goes by
  if (!text || text === "0") return tags.some((t) => /^gratis$/i.test(t)) ? { ...none, priceMinDKK: 0, priceMaxDKK: 0, free: true } : none;
  const found = BARE.exec(text)?.slice(1) ?? [...text.matchAll(AMOUNT)].flatMap((m) => m.slice(1));
  const amounts = found.filter(Boolean).map((n) => Number(n!.replace(/\./g, "")));
  if (amounts.some((n) => n > 0)) return { priceMinDKK: Math.min(...amounts), priceMaxDKK: Math.max(...amounts), priceText: text, free: false };
  // "Gratis", "Gratis adgang", "0 kr."; not "Gratis for medlemmer"
  const free = amounts.length > 0 || /^(?:gratis|free|fri entr[eé])(?: (?:adgang|entr[eé]|admission|entry))?[.!]?$/i.test(text);
  return free ? { priceMinDKK: 0, priceMaxDKK: 0, priceText: text, free: true } : { ...none, priceText: text };
}

/** "2027-01-13T19:00" to "2027-01-14T19:00" is a day; more is an exhibition, a camp or a course, which has no one evening to come on. */
const DAY = 86_400_000;
/** An exhibition with a row of its own for each open day; its opening or a tour of it is an event. */
const EXHIBITION = /^(?:særudstilling|udstilling|exhibition)(?!\p{L})/iu;
const OPENING = /fernisering|åbning|rundvisning|omvisning|opening|tour/i;
/** What one joins for several times, or as a member. "Hver torsdag" stays: one may come once. */
const COURSE = /(?<!\p{L})(?:gruppe|kursus)?forløb(?!\p{L})|generalforsamling|(?<!\p{L})\d+ (?:mødegange|undervisningsgange|kursusgange)/iu;
/** "4 gange", "- 4 gange for kun 45 kr."; not "3 gange om ugen". */
const TIMES = /(?<!\p{L})(?:[2-9]|1\d) gange(?! (?:om|i|pr|på|så|flere|mere))(?!\p{L})/iu;

export function leftOut(o: Occurrence): boolean {
  const title = line(o.event.title) ?? "";
  if (!o.event.publicAccess || Date.parse(o.end) - Date.parse(o.start) > DAY) return true;
  if (EXHIBITION.test(title) && !OPENING.test(title)) return true;
  return COURSE.test(title) || TIMES.test(`${title}\n${line(o.event.excerpt) ?? ""}`);
}

/** Whether it is in the city; an event with neither postcode nor town is: the database is the municipality's own. */
function here(place: Occurrence["event"]["location"]): boolean {
  const town = line(place?.city)?.replace(/ [CNV]$/, "");
  return inCity("aarhus", place?.postalCode?.trim()) ?? (!town || (CITIES.aarhus.towns as readonly string[]).includes(town));
}

/** The point it was given or geocoded to, when it is one in Denmark. */
function pointOf(c: (number | null)[] | null | undefined): Row["point"] {
  const [lat, lng] = c ?? [];
  return lat && lng && lat > 54 && lat < 58 && lng > 8 && lng < 16 ? { lat, lng } : null;
}

const SOLD_OUT = /udsolgt|sold ?out/i;
const CANCELLED = /(?<!\p{L})(?:aflyst|udskudt|cancel+ed|postponed)(?!\p{L})/iu;

/** One occurrence as a row; "outside" for one that is not in Aarhus, null for one that cannot be read. */
export function toRow(o: Occurrence): Row | "outside" | null {
  const { event } = o;
  const start = clock(o.start);
  const end = clock(o.end);
  const title = line(event.title);
  if (!start || !end || !title) return null;
  if (!here(event.location)) return "outside";
  const place = event.location;
  // Midnight to midnight is all day: no hour was given.
  const allDay = start.time === "00:00" && /^(?:00:00|23:59)$/.test(end.time);
  const town = [place?.postalCode, place?.city].map(line).filter(Boolean).join(" ");
  const street = line(place?.street);
  const excerpt = line(event.excerpt);
  const text = plain(event.description);
  const says = `${o.status ?? ""} ${title}`;
  return {
    id: String(o.entityId),
    title,
    date: start.date,
    time: allDay ? null : start.time,
    endTime: allDay || o.end === o.start ? null : end.time,
    venue: line(place?.name),
    address: street ? [street, town].filter(Boolean).join(", ") : null,
    point: pointOf(place?.coordinates),
    area: "aarhus",
    organiser: line(event.organizer?.name),
    tags: event.tags,
    ...priceOf(o.ticketPriceRange, event.tags),
    soldOut: SOLD_OUT.test(says) || null,
    cancelled: CANCELLED.test(says),
    url: `https://aarhusguiden.dk/begivenheder?id=${event.entityId}`,
    ticketUrl: event.ticketUrl?.startsWith("https://") ? event.ticketUrl : null,
    // the excerpt is often the text's first words
    description: [excerpt && !text?.replace(/\n/g, " ").startsWith(excerpt) ? excerpt : null, text].filter(Boolean).join("\n") || null,
  };
}
