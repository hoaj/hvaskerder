// Pure helpers that read DGI Byen's own calendar (www.dgibyen.dk/da/dgi-byens-kalender) out of its page and turn each
// event into the command's row.
import { z } from "zod";
import { ADDRESS, MEMBERS_ONLY, VENUE, isRealDate, type Row } from "./events";

export const SITE = "https://www.dgibyen.dk";

const text = z.string().nullish();
const tags = z.array(z.object({ name: z.string() })).nullish();
const price = z.object({
  label: text /* pr. deltager - Kun 110 pladser */,
  prefix: text /* Fra */,
  price: text /* 110, or words of its own */,
  text,
  minPrice: text,
  maxPrice: text,
  description: text /* also UDSOLGT */,
});
const entry = z.object({
  id: z.string().min(1),
  route: z.object({ path: z.string().min(1) }),
  properties: z.object({
    title: text,
    dateText: text /* the day as the page shows it: 22. januar, 15. - 17. februar */,
    sortingDate: text /* 2027-02-15T00:00:00, the first day or near it; the only place with the year */,
    displayDate: text /* the last day or near it */,
    timeSpan: text /* 18:40-20:30, kl. 9-12, or words */,
    subjectTag: tags /* Event, Camp, Foredrag, Forløb */,
    targetGroup: tags /* Alle, Voksne, For større børn og unge */,
    capacityText: text,
    prices: z.object({ items: z.array(z.object({ content: z.object({ properties: price }) })) }).nullish(),
    link: z.array(z.object({ url: text, title: text })).nullish(),
    locationName: text /* DGI Byen, Vandkulturhuset */,
    locationStreet: text,
    locationPostalCode: text,
    locationCity: text,
    description: text,
    text: z.object({ markup: text }).nullish(),
  }),
});
export type Entry = z.infer<typeof entry>;

/**
 * The text the page's `self.__next_f.push([1, "…"])` scripts carry, joined: the data (React Server Components) the
 * page was rendered from. Other scripts give nothing.
 */
export function flightOf(scripts: readonly string[]): string {
  let out = "";
  for (const script of scripts) {
    const m = /^\s*self\.__next_f\.push\((\[[\s\S]*\])\)\s*;?\s*$/.exec(script);
    if (!m) continue;
    try {
      const chunk = JSON.parse(m[1]!) as unknown[];
      if (chunk[0] === 1 && typeof chunk[1] === "string") out += chunk[1];
    } catch {
      // a script that only looks like one: not the data
    }
  }
  return out;
}

/**
 * A text as the data writes it: a long one is a chunk of its own (`54:T<its bytes in hex>,<text>`) that the calendar
 * names ("$54"), a missing one is "$undefined", and one that starts with a $ gets another ("$$").
 */
function textOf(flight: string, value: string): string | null {
  if (value.startsWith("$$")) return value.slice(1);
  if (!value.startsWith("$")) return value;
  const chunk = /^\$[0-9a-f]+$/.test(value) ? new RegExp(`(?<![0-9a-f])${value.slice(1)}:T([0-9a-f]+),`).exec(flight) : null;
  if (!chunk) return null;
  const at = chunk.index + chunk[0].length;
  const bytes = parseInt(chunk[1]!, 16);
  return new TextDecoder().decode(new TextEncoder().encode(flight.slice(at, at + bytes)).subarray(0, bytes));
}

/** The JSON object that starts at `start`, its texts read; undefined when none does. */
function objectAt(flight: string, start: number): unknown {
  let depth = 0;
  let inString = false;
  for (let i = start; i < flight.length; i++) {
    const c = flight[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) {
      try {
        return JSON.parse(flight.slice(start, i + 1), (_, v) => (typeof v === "string" ? textOf(flight, v) : v)) as unknown;
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

/** Every event of the calendar, read from its page's scripts; a string saying what is wrong when it cannot be read (Drift). */
export function readCalendar(scripts: readonly string[]): Entry[] | string {
  const flight = flightOf(scripts);
  const at = flight.indexOf('"events":{');
  // the calendar's own shape: its events by the first of their month, `{"2027-01-01T00:00:00.000Z":[…]}`
  const months = z.record(z.string(), z.array(entry)).safeParse(at < 0 ? undefined : objectAt(flight, at + '"events":'.length));
  if (!months.success) return `the calendar's events changed: ${months.error.issues[0]?.path.slice(1).join(".")} ${months.error.issues[0]?.message}`;
  const entries = Object.values(months.data).flat();
  if (entries.length > 0 && !entries.some((e) => toRow(e) !== null)) return "no event in the calendar has a title and a date";
  return entries;
}

const NAMED: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", hellip: "…", ndash: "–", mdash: "—" };
/** Text with its tags dropped and its HTML entities turned back into characters, on one line. */
export function plain(s: string | null | undefined): string {
  return (s ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] !== "#") return NAMED[e.toLowerCase()] ?? m;
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

const MONTHS = ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
const DAYS = /^(\d{1,2})\.\s*(\p{L}{3})?\p{L}*\.?\s*(?:(?:[-–]|til)\s*(\d{1,2})\.\s*(\p{L}{3})\p{L}*)?/iu;
/**
 * The first day of `22. januar`, `15. - 17. februar` or `28.februar - 1.marts`, and whether it is of several days. The page
 * names no year and its data's own dates can be a day off what it shows (`13. - 14. marts` as the 14th and the 15th), so
 * the day is the one shown, in the year that puts it nearest to the data's.
 */
export function dayOf(shown: string | null | undefined, near: string | null | undefined): { date: string; several: boolean } | null {
  const m = DAYS.exec(plain(shown));
  const month = MONTHS.indexOf((m?.[2] ?? m?.[4] ?? "").toLowerCase()) + 1;
  const about = Date.parse(`${(near ?? "").slice(0, 10)}T00:00:00Z`);
  if (!m || !month || Number.isNaN(about)) return null;
  const year = new Date(about).getUTCFullYear();
  const [date] = [year - 1, year, year + 1]
    .map((y) => `${y}-${String(month).padStart(2, "0")}-${m[1]!.padStart(2, "0")}`)
    .filter(isRealDate)
    .sort((a, b) => Math.abs(Date.parse(a) - about) - Math.abs(Date.parse(b) - about));
  return date ? { date, several: m[3] !== undefined } : null;
}

const SPAN = /^(?:kl\.?\s*)?(\d{1,2})(?:[:.](\d{2}))?\s*(?:[-–]|til)\s*(\d{1,2})(?:[:.](\d{2}))?(?!\d)/i;
const START = /^(?:kl\.?\s*(\d{1,2})(?:[:.](\d{2}))?|(\d{1,2})[:.](\d{2}))(?!\d)/i;
/** `18:40-20:30`, `kl. 9-12` or `kl. 19.30` as its start and its end; nulls for words of its own (`Se program på linket`). */
export function spanOf(shown: string | null | undefined): { time: string | null; endTime: string | null } {
  const at = (h: string | undefined, min = "00") => (h && Number(h) < 24 && Number(min) < 60 ? `${h.padStart(2, "0")}:${min}` : null);
  const span = SPAN.exec(plain(shown));
  if (span) return { time: at(span[1], span[2]), endTime: at(span[3], span[4]) };
  const start = START.exec(plain(shown));
  return { time: at(start?.[1] ?? start?.[3], start?.[2] ?? start?.[4]), endTime: null };
}

const STATUS = /\s*[-–(\[]*\s*(?<!\p{L})(?:udsolgt|aflyst|udskudt)(?!\p{L})[\s)\]!:.–-]*/giu;
const SOLD = /(?<!\p{L})udsolgt(?!\p{L})/iu;
const OFF = /(?<!\p{L})(?:aflyst|udskudt)(?!\p{L})/iu;

/**
 * The price: the lowest and the highest of the amounts the event gives, without the members' own; `Gratis` when every price
 * says so. An amount in words ("35 kr. for første person …") is only in the text.
 */
export function priceIn(items: readonly z.infer<typeof price>[]): Pick<Row, "priceDKK" | "priceMaxDKK" | "free" | "priceText"> {
  const open = items.filter((p) => !/(?<!ikke[ -])medlem/i.test(p.label ?? ""));
  const amounts = open.flatMap((p) => [p.price, p.minPrice, p.maxPrice]).filter((n): n is string => /^\d+$/.test(n?.trim() ?? "")).map(Number);
  const words = open.map((p) => (p.price ? [p.prefix, p.price] : [[p.minPrice, p.maxPrice].filter(Boolean).join("-")]).filter(Boolean).join(" ").trim()).filter(Boolean);
  const free = words.length > 0 && words.every((w) => /^(?:0|gratis|fri entré)$/i.test(w));
  if (free) return { priceDKK: 0, free: true, priceText: "Gratis" };
  const said = words.map((w) => (/\d$/.test(w) ? `${w} kr.` : w)).join(" / ") || null;
  const paid = amounts.filter((n) => n > 0);
  if (!paid.length) return { priceDKK: null, free: null, priceText: said };
  const [min, max] = [Math.min(...paid), Math.max(...paid)];
  return { priceDKK: min, ...(max > min && { priceMaxDKK: max }), free: false, priceText: said };
}

/** The age an event for children is from (`for børn i alderen 7-13 år`), or the one a grown-ups' event names (`kun for personer over 20 år`). */
export function ageIn(groups: readonly string[], text: string): number | null {
  const m = (groups.some((g) => /børn|unge/i.test(g)) && /(?<!\d)(\d{1,2})\s*[-–]\s*\d{1,2}[\s-]*år/i.exec(text)) || /kun for (?:\p{L}+ )?(?:over|fra|fyldt) (\d{1,2}) år/iu.exec(text);
  return m ? Number(m[1]) : null;
}

/** A saunagus: read from the booking list, which has every one of them, so it is not shown twice. "August" is none. */
const SAUNAGUS = /gus(?:en|mester\p{L}*|events?)?(?!\p{L})/iu;
/** A course over several times, by the calendar's own word for the kind of event. */
const COURSE = /^(?:forløb|hold|kursus)/i;
/** A fair or a conference for a trade: by the title, or by a word of the text that says who it is for. */
const TRADE = /(?<!\p{L})(?:konference|kongres|årsmøde|generalforsamling)(?!\p{L})/iu;
const TRADE_TEXT = /(?<!\p{L})(?:(?:fag|branche|job|karriere)messen?|for (?:fagfolk|(?:fag)?professionelle)|b2b)(?!\p{L})/iu;

/**
 * One event as a row; "out" for one that is not for the map (a saunagus, a course, only for members or a trade), null for
 * one with no readable title or day, which the command counts as unreadable. An event of several days is on its first: a
 * camp is signed up for as a whole.
 */
export function toRow(e: Entry): Row | "out" | null {
  const p = e.properties;
  const prices = (p.prices?.items ?? []).map((i) => i.content.properties);
  const raw = plain(p.title);
  const title = raw.replace(STATUS, " ").trim() || raw;
  const day = dayOf(p.dateText, p.sortingDate ?? p.displayDate);
  if (!title || !day) return null;
  const kinds = (p.subjectTag ?? []).map((t) => t.name);
  const groups = (p.targetGroup ?? []).map((t) => t.name);
  const said = [plain(p.description), plain(p.text?.markup)].filter(Boolean).join(" ");
  const notes = prices.flatMap((i) => [i.label, i.text, i.description]).map(plain).join(" ");
  if (SAUNAGUS.test(title) || kinds.some((k) => COURSE.test(k)) || TRADE.test(title)) return "out";
  if (MEMBERS_ONLY.test(`${title} ${notes} ${said}`) || TRADE_TEXT.test(`${title} ${said}`)) return "out";
  const status = `${raw} ${notes} ${plain(p.capacityText)}`;
  const place = [plain(p.locationStreet), [plain(p.locationPostalCode), plain(p.locationCity)].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const url = new URL(e.route.path, SITE).href;
  return {
    id: e.id,
    title,
    category: kinds[0] ?? "Event",
    audience: groups,
    date: day.date,
    ...spanOf(p.timeSpan),
    venue: plain(p.locationName) || VENUE,
    address: place || ADDRESS,
    area: "kbh",
    ...priceIn(prices),
    ageFrom: ageIn(groups, said),
    soldOut: SOLD.test(status) ? true : null,
    cancelled: OFF.test(status),
    url,
    ticketUrl: p.link?.find((l) => /^https?:/i.test(l.url ?? ""))?.url ?? null,
    description: [day.several && `${plain(p.dateText)}.`, said].filter(Boolean).join(" ") || null,
  };
}

/**
 * The calendar's rows for the map; null for an event that could not be read, unless its data's own date is outside the
 * period: that one says nothing about it.
 */
export function rowsOf(entries: readonly Entry[], from: string, to: string): (Row | null)[] {
  return entries.flatMap((e) => {
    const row = toRow(e);
    if (row === "out") return [];
    const near = (e.properties.sortingDate ?? e.properties.displayDate)?.slice(0, 10);
    return row === null && near && (near < from || near > to) ? [] : [row];
  });
}
