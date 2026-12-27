// Pure helpers that turn the entries of Tanken's calendar into the command's rows.
import type { CityId } from "../../../../cities";

const ORIGIN = "https://www.tankenkiosk.dk";
const CALENDAR = `${ORIGIN}/pages/aktiviteter/aktiviteter.html`;
/** The pause before each activity's page. Tests change it. */
export const timing = { pauseMs: 1000 };

/** Tanken's place in each city; `location` is the calendar's word for it. It has one in Odense too (vestergade). */
export const PLACES = {
  kbh: { location: "guldbergsgade", venue: "Tanken i Guldbergsgade", address: "Ahornsgade 24, 2200 København N" },
  aarhus: { location: "graven", venue: "Tanken i Graven", address: "Graven 26, 8000 Aarhus C" },
} as const satisfies Partial<Record<CityId, { location: string; venue: string; address: string }>>;
export type PlaceCity = keyof typeof PLACES;

/** An activity as the calendar has it: every week on `weekday` (0 is Sunday, as in JavaScript), or once on `date`. */
export type Entry = {
  location: string;
  title: string;
  weekday?: number | null;
  date?: string | null;
  start?: string | null;
  end?: string | null;
  url?: string | null;
};

export type Row = {
  id: string;
  title: string;
  date: string;
  time: string;
  endTime: string | null;
  venue: string;
  address: string;
  area: PlaceCity;
  priceDKK: null;
  free: null;
  priceText: null;
  cancelled: boolean;
  url: string;
  ticketUrl: null;
  description: string | null;
};

/**
 * The array or object a script assigns to `const <name>`, written as JavaScript: keys without quotes, comments and a comma
 * after the last item are fine (JSON5). It ends at the first closing bracket that makes it whole. Undefined when the
 * script has none, or it holds more than plain values.
 */
export function literalOf(script: string, name: string): unknown {
  const at = new RegExp(String.raw`^\s*(?:const|let|var)\s+${name}\s*=\s*(?=[[{])`, "m").exec(script);
  if (!at) return undefined;
  const start = at.index + at[0].length;
  const close = script[start] === "[" ? "]" : "}";
  for (let end = script.indexOf(close, start); end !== -1; end = script.indexOf(close, end + 1)) {
    try {
      return Bun.JSON5.parse(script.slice(start, end + 1));
    } catch {
      // a bracket inside the literal: on to the next
    }
  }
  return undefined;
}

export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
export const nextDay = (date: string): string => new Date(Date.parse(`${date}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** "17:00" or "9:00" as HH:MM; null for anything else. */
export function clockOf(text: string | null | undefined): string | null {
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(text?.trim() ?? "");
  return m && Number(m[1]) < 24 ? `${m[1]!.padStart(2, "0")}:${m[2]}` : null;
}

const isWeekday = (n: number | null | undefined): n is number => Number.isInteger(n) && n! >= 0 && n! <= 6;
/** Whether it says when it is: a start, and a weekday or a date. */
export const isReadable = (e: Entry): boolean => !!e.title.trim() && clockOf(e.start) !== null && (isWeekday(e.weekday) || isRealDate(e.date ?? ""));
/** As the calendar decides it: every week on its weekday, and on its date. */
export const isOn = (e: Entry, date: string): boolean => e.date === date || e.weekday === new Date(`${date}T12:00:00Z`).getUTCDay();

/** The activity's page on the site, by the name in its address; null when it links to none (or elsewhere). */
export const pageOf = (e: Entry): string | null => /^\/pages\/aktiviteter\/([a-z0-9-]+)\.html$/.exec(e.url ?? "")?.[1] ?? null;

function linkOf(e: Entry): string {
  const link = e.url && URL.canParse(e.url, CALENDAR) ? new URL(e.url, CALENDAR) : null;
  return link && /^https?:$/.test(link.protocol) ? link.href : `${CALENDAR}?location=${e.location}`;
}

const slug = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");

/** A readable entry on one of its days. */
export function toRow(e: Entry, date: string, city: PlaceCity, description: string | null): Row {
  const time = clockOf(e.start)!;
  const title = e.title.replace(/\s+/g, " ").trim();
  const { location, venue, address } = PLACES[city];
  return {
    id: `${location}-${slug(title)}-${date}-${time.replace(":", "")}`,
    title,
    date,
    time,
    endTime: clockOf(e.end),
    venue,
    address,
    area: city,
    // the site names no price, nor says that it is free
    priceDKK: null,
    free: null,
    priceText: null,
    cancelled: /(?<!\p{L})(?:aflyst|udskudt)(?!\p{L})/iu.test(title),
    url: linkOf(e),
    ticketUrl: null,
    description,
  };
}
