// Pure helpers that turn an entry in Fællesskabets Hus's calendar (The Events Calendar) into the command's row.

export const VENUE = "Fællesskabets Hus";
export const ADDRESS = "Ringen 6, 8200 Aarhus N";

/** About one request a second. */
export const timing = { pauseMs: 800 };

type Text = string | null | undefined;
export type Entry = {
  id: number;
  title: string;
  description?: Text;
  url: string;
  all_day: boolean;
  /** Wall clock in Copenhagen, "YYYY-MM-DD HH:MM:SS". */
  start_date: string;
  end_date: string;
  cost?: Text;
  website?: Text;
  hide_from_listings?: boolean;
  organizer?: { organizer: string }[];
  venue?: { venue?: Text; address?: Text; zip?: Text; city?: Text } | unknown[] | null;
};

export type Row = {
  id: string;
  title: string;
  date: string;
  time: string | null;
  endTime: string | null;
  venue: string;
  address: string | null;
  area: "aarhus";
  organizer: string | null;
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

export const addDays = (day: string, n: number): string => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const NAMED: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", hellip: "…" };
/** HTML as one line of text, its entities (&#038;, &#8211;) turned back into characters; null when empty. */
export function plain(html: Text): string | null {
  const text = (html ?? "")
    .replace(/<(?:br|\/p|\/div|\/li|\/h\d)\b[^>]*>/gi, " ")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] !== "#") return NAMED[e.toLowerCase()] ?? m;
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
    });
  return text.replace(/\s+/g, " ").trim() || null;
}

const STATUS = /[\s([\-–—:|!]*(?<!\p{L}|næsten )(udsolgt|aflyst|udskudt)(?!\p{L}|\s+fra(?!\p{L}))[\s)\]\-–—:|!]*/iu;
/** The title without its status word, and the status it gave: "AFLYST: Yoga". "Udskudt fra …" is the new date's own entry. */
export function statusOf(raw: string): { title: string; soldOut: true | null; cancelled: boolean } {
  const word = STATUS.exec(raw)?.[1]?.toLowerCase();
  const title = word ? raw.replace(STATUS, " ").trim() || raw : raw;
  return { title, soldOut: word === "udsolgt" || null, cancelled: word === "aflyst" || word === "udskudt" };
}

/** What the text says before anything else: "Desværre aflyst da for få tilmeldte", "ALLE PLADSER ER FYLDT OP". */
const OFF = /^(?:desværre )?aflyst(?!\p{L})/iu;
const FULL = /^alle pladser er (?:fyldt|optaget|udsolgt)/i;

/** The entry's name. One with no title is named by its text, when that is one short line: "Romankoncert m. … kl. 19.30". */
export function nameOf(e: Entry): string | null {
  const title = plain(e.title);
  if (title) return title;
  const text = plain(e.description)?.replace(/[\s,]*(?:kl\.? ?\d{1,2}(?:[.:]\d\d)?(?: ?[-–] ?\d{1,2}(?:[.:]\d\d)?)?)[\s.]*$/i, "") ?? "";
  return /\p{L}/u.test(text) && text.length <= 100 ? text : null;
}

/**
 * What the calendar holds that is no event for anyone: services held for the parish, private hire, the house's own meetings
 * and committees, its getting ready, cleaning and tuning, a choir's rehearsal, and the tours it gives to one party.
 */
const NOT_AN_EVENT = /gudstjeneste|(?<!\p{L})(?:forberedelse|rengøring|\p{L}+udvalg\p{L}*|biografmøde|bliver stemt|øve ?aften|rundvisning|fremvisning|andagt|\p{L}*dåb|bryllup|vielse|bisættelse|begravelse|konfirmation|konfirmand\p{L}*|lukket|privat\p{L}*|udlejet|reserver\p{L}*|optaget|generalforsamling|bestyrelsesmøde|menighedsrådsmøde)(?!\p{L})/iu;
/** A course or a card for several times, unless the text says that one may come for one: "eller drop in for 50 kr. pr. klasse". */
const COURSE = /(?<!\p{L})(?:klippekort|kursus|kurset|forløb|sæsonkort|holdstart|\d+ gange)(?!\p{L})/iu;
const DROP_IN = /drop[- ]?in|enkelt(?:gang|billet|time)|pr\. gang/i;

/** `Gratis` is free; a price in the text ("Pris: Kun 50 kr. pr. billet", "drop in for 50 kr.") goes before the calendar's own field, which has said "Gratis" of a film with tickets. */
export function priceOf(cost: Text, text: Text): Pick<Row, "priceDKK" | "free" | "priceText"> {
  const kr = (n: string) => ({ priceDKK: Number(n), free: false, priceText: `${n} kr.` });
  const said = /(?:drop[- ]?in(?: for)?|(?<!\p{L})(?:pris|entré|billet(?:ter)?|billetpris|deltagelse)):? (?:er |koster |kun |for )*(\d{1,4}) ?(?:kr|,-)/iu.exec(text ?? "")?.[1];
  if (said) return kr(said);
  const field = plain(cost);
  const amount = /^(\d{1,4})(?:,00)? ?(?:kr\.?)?$/i.exec(field ?? "")?.[1];
  if (Number(amount) > 0) return kr(amount!);
  if (/^(?:gratis|fri entré|0(?:,00)? ?(?:kr\.?)?)$/i.test(field ?? "") || /(?:gratis|fri) (?:adgang|entré)|(?:adgang|entré|deltagelse|det) er gratis/i.test(text ?? "")) return { priceDKK: 0, free: true, priceText: "Gratis" };
  return { priceDKK: null, free: null, priceText: field };
}

const CLOCK = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/;
const at = (s: string) => {
  const m = CLOCK.exec(s);
  return m && isRealDate(m[1]!) ? { date: m[1]!, time: m[2]! } : null;
};
const hhmm = (h: string, m = "00") => `${h.padStart(2, "0")}:${m}`;
/** An hour of the text that is not the event's own start. */
const ASIDE = /(?:dør(?:e|ene)?(?: er)? åb\p{L}*(?: fra)?|spisning|slutter(?: ca\.?)?|senest|inden|før|ankomst|tilmeld\p{L}*)\s*$/iu;

/**
 * The hours of the event. The calendar has when the house is booked, and the text sometimes says when the event itself is:
 * "Ceremonien er fra kl. 18-21" of a booking from 15:00 to 22:30, or the title: "Fællessang kl 19.30". Where it gives only
 * a start, the end is not known.
 */
export function hoursOf(start: string, end: string | null, text: Text): { time: string; endTime: string | null } {
  const said = [...(text ?? "").matchAll(/(?<!\p{L})kl\.? ?(\d{1,2})(?:[.:](\d\d))?(?: ?[-–] ?(\d{1,2})(?:[.:](\d\d))?)?(?!\d)/giu)]
    .filter((m) => !ASIDE.test((text ?? "").slice(0, m.index)))
    .map((m) => ({ time: hhmm(m[1]!, m[2]), endTime: m[3] ? hhmm(m[3], m[4]) : null }));
  const own = !end || said.some((s) => s.time === start) ? undefined : said.find((s) => s.time > start && s.time < end && (!s.endTime || s.endTime <= end));
  return own ?? { time: start, endTime: end };
}

const placeOf = (e: Entry) => {
  const place = e.venue && !Array.isArray(e.venue) ? e.venue : null;
  const [name, street, zip, city] = [place?.venue, place?.address, place?.zip, place?.city].map(plain) as (string | null)[];
  if (!name || name === VENUE) return { venue: VENUE, address: ADDRESS };
  return { venue: name, address: [street, [zip, city].filter(Boolean).join(" ")].filter(Boolean).join(", ") || null };
};

/** Whether an entry has the start that every entry has. */
export const isReadable = (e: Entry): boolean => at(e.start_date) !== null;

/** One entry as a row; "out" for what is no event for anyone, null for one with no readable start, or that runs over several days. */
export function toRow(e: Entry): Row | "out" | null {
  const start = at(e.start_date);
  const end = at(e.end_date);
  if (!start) return null;
  const name = nameOf(e);
  const text = plain(e.description);
  // an entry with neither title nor a text that names it is only a booking
  if (!name || NOT_AN_EVENT.test(name) || (COURSE.test(`${name} ${text ?? ""}`) && !DROP_IN.test(text ?? ""))) return "out";
  // a night may end the next morning; anything longer is days whose hours the calendar does not say
  if (end && end.date > start.date && !(end.date === addDays(start.date, 1) && end.time <= start.time)) return null;
  const status = statusOf(name);
  const until = !end || e.end_date === e.start_date ? null : end.time;
  return {
    // each showing is an entry of its own in the calendar
    id: String(e.id),
    title: status.title,
    soldOut: status.soldOut || FULL.test(text ?? "") || null,
    cancelled: status.cancelled || OFF.test(text ?? ""),
    date: start.date,
    ...(e.all_day ? { time: null, endTime: null } : end && end.date > start.date ? { time: start.time, endTime: until } : hoursOf(start.time, until, `${plain(e.title) ?? ""} ${text ?? ""}`)),
    ...placeOf(e),
    area: "aarhus",
    organizer: (e.organizer ?? []).map((o) => plain(o.organizer)).filter(Boolean).join(", ") || null,
    ...priceOf(e.cost, text),
    url: e.url,
    ticketUrl: /^https:\/\//.test(e.website ?? "") ? e.website! : null,
    description: text,
  };
}

export type Selection = {
  today: string;
  from: string;
  to: string;
  includeCancelled: boolean;
  limit: number;
  /** The calendar had pages left that were not read. */
  truncated: boolean;
};

export function selectEvents(entries: readonly Entry[], sel: Selection) {
  const seen = new Set<number>();
  const rows: Row[] = [];
  let unreadable = 0;
  for (const e of entries) {
    if (seen.has(e.id) || e.hide_from_listings) continue;
    seen.add(e.id);
    const row = toRow(e);
    if (row === "out") continue;
    if (!row) {
      // An entry dated outside the period says nothing about it.
      const start = at(e.start_date)?.date;
      if (!start || (start <= sel.to && (at(e.end_date)?.date ?? start) >= sel.from)) unreadable++;
      continue;
    }
    if (row.date < sel.from || row.date > sel.to || (row.cancelled && !sel.includeCancelled)) continue;
    rows.push(row);
  }
  rows.sort((a, b) => `${a.date} ${a.time ?? "99:99"}`.localeCompare(`${b.date} ${b.time ?? "99:99"}`));
  return {
    source: "Fællesskabets Hus (faellesskabetshus.dk)",
    total: rows.length,
    // Today is never whole, as in the plugin's other sources: what has begun may be taken down.
    complete: sel.from > sel.today && !sel.truncated && unreadable === 0 && rows.length <= sel.limit,
    unreadable,
    events: rows.slice(0, sel.limit),
  };
}
