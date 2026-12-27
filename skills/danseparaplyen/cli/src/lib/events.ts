// Pure helpers that turn the calendar's events into the command's rows.
import { CITIES, inCity } from "../../../../cities";

type Field = (string | null)[] | string | undefined;
export type Entry = {
  _ID: string;
  unix_start: number;
  unix_end: number;
  event_pmv: { _status?: Field; evcal_location_name?: Field; evcal_location?: Field; evcal_organizer?: Field; ife_facebook_event_id?: Field; ife_event_link?: Field };
};
export type Card = { id: string | null; title: string | null; url: string | null; text: string[] | null };

export type Row = {
  id: string;
  title: string;
  date: string;
  time: string;
  endTime: string | null;
  venue: string | null;
  address: string | null;
  area: "aarhus";
  organiser: string | null;
  priceDKK: number | null;
  free: boolean | null;
  priceText: string | null;
  ageFrom: number | null;
  soldOut: true | null;
  cancelled: boolean;
  url: string;
  facebookUrl: string | null;
  ticketUrl: string | null;
  description: string | null;
};

export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** An event's instant as Copenhagen's date and time. */
export function clock(unix: number): { date: string; time: string } {
  const [date, time] = new Date(unix * 1000).toLocaleString("sv-SE", { timeZone: "Europe/Copenhagen", dateStyle: "short", timeStyle: "short" }).split(" ");
  return { date: date!, time: time! };
}

const valueOf = (f: Field): string => (Array.isArray(f) ? f[0] : f)?.trim() ?? "";

const cardOf = (e: Entry, cards: readonly Card[]) => cards.find((c) => c.id === `event_${e._ID}` && c.title && c.url);
export const isReadable = (e: Entry, cards: readonly Card[]): boolean => cardOf(e, cards) !== undefined;

// A status put before or after the title: "UDSOLGT – Rebel dancer", "Nytårsbal (AFLYST)", not "Nytårsbal – næsten udsolgt".
const WORD = String.raw`(udsolgt|sold out|aflyst|cancell?ed|udskudt|postponed)(?!\p{L})`;
const STATUS = new RegExp(String.raw`^[(\[]?${WORD}[\s\-–—:!)\]]*|\s*[-–—:(\[]\s*${WORD}[\s!.)\]]*$`, "iu");

/** The title without its status word, and the status it gave. */
export function statusOf(raw: string): { title: string; soldOut: true | null; cancelled: boolean } {
  const m = STATUS.exec(raw);
  const word = m?.[1] ?? m?.[2];
  const soldOut = !!word && /udsolgt|sold out/i.test(word);
  return { title: m ? raw.replace(STATUS, "").trim() : raw, soldOut: soldOut || null, cancelled: !!word && !soldOut };
}

/** Houses in Aarhus the calendar names without their address, or by the address alone. */
const HOUSES: Record<string, string> = {
  Folkestedet: "Carl Blochs Gade 28, 8000 Aarhus C",
  Dokk1: "Hack Kampmanns Plads 2, 8000 Aarhus C",
  KlostergadeCentret: "Klostergade 37, 8000 Aarhus C",
  Brobjergskolen: "Frederiks Allé 20, 8000 Aarhus C",
  "Teater Refleksion": "Frederiksgade 72B, 8000 Aarhus C",
  Globus1: "Gudrunsvej 3, 8220 Brabrand",
  Strandskolen: "8240 Risskov",
};
const IN_TOWN = new RegExp(String.raw`(?<!\p{L})(?:${CITIES.aarhus.towns.join("|")})(?!\p{L})`, "u");
const ONLY_TOWN = new RegExp(String.raw`^(?:\d{4} )?(?:${CITIES.aarhus.towns.join("|")})(?: [CNV])?$`, "u");
/** An address in the text: "Klostergade 37, Aarhus C", "8220 Brabrand". Not the town alone: a band can be "fra Aarhus". */
const inText = (text: string) => /Aarhus [CNV](?!\p{L})/u.test(text) || [...text.matchAll(/(?<!\d)(\d{4}) (?=\p{Lu})/gu)].some((m) => inCity("aarhus", m[1]));

/** Where an event is, or null when nothing says that it is in Aarhus: the calendar has events all over Denmark and in Norway. */
export function placeOf(e: Entry, title: string, text: string): { venue: string | null; address: string | null } | null {
  const place = (valueOf(e.event_pmv.evcal_location) || valueOf(e.event_pmv.evcal_location_name)).replace(/,?\s*(?:Denmark|Danmark)$/i, "");
  const postcode = /(?<!\d)(\d{4}) \p{L}/u.exec(place)?.[1];
  if ((postcode && !inCity("aarhus", postcode)) || /,\s*(?:Norway|Norge|Sweden|Sverige|Germany|Tyskland)$/i.test(place)) return null;
  const town = place === "" || ONLY_TOWN.test(place);
  const house = Object.entries(HOUSES).find(([name, address]) => (town ? title : place).includes(name) || place.split(",")[0] === address.split(",")[0]);
  if (house) return { venue: house[0], address: house[1] };
  const by = `${title} ${valueOf(e.event_pmv.evcal_organizer)}`;
  const here = postcode || IN_TOWN.test(place) || /(?:Aarhus|Århus)(?!\p{L})/u.test(by) || inText(text);
  if (!here) return null;
  if (town) return { venue: null, address: null };
  if (!/\d/.test(place)) return { venue: place, address: null };
  // "Det Blå Hus, Oddervej 80, 8270 Højbjerg", or the address alone
  const named = /^([^\d,]+), (.+)$/.exec(place);
  return named ? { venue: named[1]!, address: named[2]! } : { venue: null, address: place };
}

// "One-time visit: 50 kr.", "Price: 65 kroner to cover …", "185 kr. inkl bobler"; not "only 50 kr:", the year's membership.
const PRICE = /^[^\p{L}\d]*(?:(?:price|pris|billetpris|billet|entr[eé]|one-time visit)(?!\p{L})[^\d]{0,30})?(\d+(?:\.\d{3})?)(?:,(?:00|-))? ?(?:kr|kroner|dkk)(?!\p{L})/iu;
// "This event is FREE.", "Entré: Gratis!", "there's no entrance fee!"; not "Feel free to …" or "Gratis parkering".
const FREE =
  /(?:^[^\p{L}\d]*|(?<!\p{L})(?:entr[eé]|admission|entrance|pris|price)[^\p{L}\d]+|(?<!\p{L})(?:er|is) (?:som udgangspunkt |helt |altid |always )?)(?:gratis|free)(?!\p{L})(?! (?:parkering|parking|brug|of|to)(?!\p{L}))|no entrance fee|fri entr[eé]/iu;

/** A line without the marks and pictures around it, cut when it is a whole paragraph. */
const bare = (line: string) => {
  const text = line.replace(/^[^\p{L}\d]+|[\s/]+$/gu, "");
  return text.length <= 120 ? text : `${text.slice(0, 120).replace(/\s\S*$/, "")} …`;
};

/** The price as a line of the text says it. An event of several days has prices for its parts, so no one price. */
export function priceOf(lines: readonly string[], severalDays: boolean): Pick<Row, "priceDKK" | "free" | "priceText"> {
  const priced = lines.find((l) => PRICE.test(l));
  // the price of all its days, where one comes to the first alone
  if (priced && severalDays) return { priceDKK: null, free: false, priceText: null };
  if (priced) return { priceDKK: Number(PRICE.exec(priced)![1]!.replace(".", "")), free: false, priceText: bare(priced) };
  const free = lines.flatMap((l) => l.split(/(?<=[.!?])\s+/)).filter((s) => FREE.test(s)).sort((a, b) => a.length - b.length)[0];
  if (!free) return { priceDKK: null, free: null, priceText: null };
  // free, but one must buy a drink
  return /mandatory|obligatorisk/i.test(free) ? { priceDKK: null, free: null, priceText: bare(free) } : { priceDKK: 0, free: true, priceText: bare(free) };
}

/** "er for kvinder over 18 år", "ALLE over 16 år kan deltage", "Aldersgrænse: 30+". */
const AGE = /(?:(?:alle|kvinder|mænd|personer|deltagere) (?:over|fra)|aldersgrænse:?|min\.) (\d{2})(?: år|\+)/iu;

/**
 * What one cannot come to on the day: an audition, an association's general meeting, a course of several meetings, and a
 * workshop of several days, unless one may come to a part of it.
 */
export function leftOut(title: string, text: string, severalDays: boolean): boolean {
  if (/audition|generalforsamling/i.test(title)) return true;
  if (/kursus|course|forløb/i.test(title) && /uge \d+\s*[-–]\s*\d+|\d+[\s-]*(?:ugers|gange|undervisningsgange|weeks?)(?!\p{L})/iu.test(`${title} ${text}`)) return true;
  return severalDays && !/festival/i.test(title) && /workshop|intensi[vf]|retreat/i.test(`${title} ${text}`) && !/open class|possible to (?:participate|join) [^.]*only/i.test(text);
}

const DAY = 86_400;

/** One event as a row; null for one left out or not in Aarhus. */
export function toRow(e: Entry, cards: readonly Card[]): Row | null {
  const card = cardOf(e, cards)!;
  const { title, soldOut, cancelled } = statusOf(card.title!);
  const text = card.text?.join("\n") ?? "";
  const severalDays = e.unix_end - e.unix_start > DAY;
  const place = placeOf(e, title, text);
  if (!place || leftOut(title, text, severalDays)) return null;
  const { date, time } = clock(e.unix_start);
  const link = valueOf(e.event_pmv.ife_event_link);
  const facebookId = valueOf(e.event_pmv.ife_facebook_event_id);
  return {
    id: e._ID,
    title,
    date,
    time,
    endTime: severalDays || e.unix_end <= e.unix_start ? null : clock(e.unix_end).time,
    ...place,
    area: "aarhus",
    organiser: valueOf(e.event_pmv.evcal_organizer) || null,
    ...priceOf(card.text ?? [], severalDays),
    ageFrom: Number(AGE.exec(text)?.[1]) || null,
    soldOut,
    cancelled: cancelled || /cancel|postpone/i.test(valueOf(e.event_pmv._status)),
    url: card.url!,
    facebookUrl: facebookId ? `https://www.facebook.com/events/${facebookId}/` : null,
    ticketUrl: link.startsWith("https://") && !/^https:\/\/(?:\w+\.)?facebook\.com\//.test(link) ? link : null,
    description: text || null,
  };
}

export type Selection = { today: string; from: string; to: string; includeCancelled: boolean; limit: number };

export function selectEvents(events: readonly Entry[], cards: readonly Card[], sel: Selection) {
  const rows: Row[] = [];
  let unreadable = 0;
  for (const e of events) {
    // The calendar also answers with what began before the period and is still on: such an event is on its first day only.
    const { date } = clock(e.unix_start);
    if (date < sel.from || date > sel.to) continue;
    if (!isReadable(e, cards)) {
      unreadable++;
      continue;
    }
    const row = toRow(e, cards);
    if (row && (sel.includeCancelled || !row.cancelled)) rows.push(row);
  }
  rows.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  return {
    source: "DanseParaplyen (danseparaplyen.dk)",
    total: rows.length,
    // The calendar has no past events, and may drop today's once it is over.
    complete: sel.from > sel.today && unreadable === 0 && rows.length <= sel.limit,
    unreadable,
    events: rows.slice(0, sel.limit),
  };
}
