// Pure helpers that turn the sessions of the saunas in BookSpot's booking into the command's rows.
import type { CityId } from "../../../../cities";

/** The pause between two requests. Tests change it. */
export const timing = { pauseMs: 1000 };

/**
 * The shops this CLI reads in each city: saunas that book their gus through BookSpot and sell a ticket for one person.
 * `widget` is the id of the booking widget with all the shop sells: its page links to it
 * (https://app.bookspot.io/widget/v3?widgetId=<id>). `skips` leaves out what else it sells, by title.
 */
export type Shop = { id: string; widget: string; venue: string; address: string; url: string; skips?: RegExp };
export const SHOPS: Partial<Record<CityId, readonly Shop[]>> = {
  kbh: [
    { id: "havgus", widget: "383ed9a3-d24e-4ed2-8b95-ccc647a4f961", venue: "Havgus", address: "Krudtløbsvej 35, 1439 København K", url: "https://www.havgus.dk/saunagus" },
  ],
  aarhus: [
    {
      id: "surfagency",
      widget: "519b85f7-90cc-4788-9ebb-4d64aa598076",
      venue: "Surf Agency",
      address: "Fiskerivej 2F, 8000 Aarhus C",
      url: "https://surfagency.dk/saunagus-i-aarhus/",
      // Its Social Sauna is sauna time without a gus master; its SUP lessons stand in the calendar all winter, though they
      // run from spring to autumn.
      skips: /^social sauna$|(?<!\p{L})sup(?!\p{L})/iu,
    },
  ],
};
/** The shops as the answer's source names them. */
const NAMES: Partial<Record<CityId, string>> = {
  kbh: "Havgus",
  aarhus: "Surf Agency",
};
export const bookingUrl = (s: Shop) => `https://app.bookspot.io/widget/v3?widgetId=${s.widget}`;

type Text = string | null | undefined;
export type Product = {
  id: number;
  name: string;
  displayName?: { da?: Text } | null;
  description?: { da?: Text } | null;
  prices: { price: number }[];
  durations: { id: number; lengthInSeconds: number }[];
  minimumQuantityPerStartTime: number;
};
export type Sessions = {
  products: { rentalProductId: number; availabilities: { startDateTime: string; durations: { durationId: number; availability: number }[] }[] }[];
  soldOutStartTimes: Record<string, Record<string, string[]>>;
};

export type Row = {
  id: string;
  title: string;
  date: string;
  time: string;
  endTime: string | null;
  venue: string;
  address: string;
  area: CityId;
  priceDKK: number | null;
  free: false | null;
  priceText: string | null;
  soldOut: true | null;
  cancelled: false;
  url: string;
  ticketUrl: string;
  description: string | null;
};

export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

/** Text on one line, without its emoji and Markdown stars; null when empty. */
export function plain(s: Text): string | null {
  return (s ?? "").replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]|\*\*/gu, " ").replace(/\s+/g, " ").trim() || null;
}

/** "2027-01-06T17:00:00+01:00" as its date and HH:MM in Copenhagen; null when it is not one. */
export function dateTime(s: string): { date: string; time: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:?\d{2})$/.test(s) || !isRealDate(s.slice(0, 10)) || Number.isNaN(Date.parse(s))) return null;
  const [date, time] = new Date(s).toLocaleString("sv-SE", { timeZone: "Europe/Copenhagen" }).split(" ");
  return { date: date!, time: time!.slice(0, 5) };
}

/** `time` and so many seconds later. */
const later = (time: string, seconds: number) => new Date(Date.parse(`2000-01-01T${time}:00Z`) + seconds * 1000).toISOString().slice(11, 16);

const titleOf = (p: Product) => plain(p.displayName?.da) ?? plain(p.name);

/** What is hired, or only for some: a private event, a room, a board, the shop's membership, a course (Surf Agency's for gus masters, Havgus' "Nordic Cold Training" of three Thursdays). */
const NOT_PUBLIC = /(?<!\p{L})privat|medlem|udlejning|leje(?!\p{L})|lokale|kursus|(?<!\p{L})training/iu;

/** Whether a product is a session with a ticket for one person: not one booked for a group, nor a course. */
export function isSession(shop: Shop, p: Product): boolean {
  const title = titleOf(p) ?? "";
  return p.minimumQuantityPerStartTime <= 1 && !p.durations.some((d) => d.lengthInSeconds >= 86_400) && !NOT_PUBLIC.test(title) && !shop.skips?.test(title);
}

/** One day's sessions as rows, and how many could not be read. */
export function toRows(shop: Shop, city: CityId, date: string, products: ReadonlyMap<number, Product>, day: Sessions): { rows: Row[]; unreadable: number } {
  // By id: a start that is sold out may be in both lists.
  const rows = new Map<string, Row>();
  let unreadable = 0;
  const add = (productId: number, time: string, durationId: number, soldOut: boolean) => {
    const p = products.get(productId);
    const title = p && titleOf(p);
    if (!title || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      unreadable++;
      return;
    }
    const length = p.durations.find((d) => d.id === durationId)?.lengthInSeconds;
    // 0 is a price the shop has not given, never "free".
    const price = Math.min(...p.prices.map((x) => x.price).filter((x) => x > 0));
    const priceDKK = Number.isFinite(price) ? price : null;
    const id = `${shop.id}-${productId}-${date}T${time}`;
    rows.set(id, {
      id,
      title,
      date,
      time,
      endTime: length ? later(time, length) : null,
      venue: shop.venue,
      address: shop.address,
      area: city,
      priceDKK,
      free: priceDKK === null ? null : false,
      priceText: priceDKK === null ? null : `${priceDKK} kr.`,
      soldOut: soldOut || null,
      cancelled: false,
      url: shop.url,
      ticketUrl: bookingUrl(shop),
      description: plain(p.description?.da),
    });
  };
  for (const { rentalProductId, availabilities } of day.products) {
    for (const { startDateTime, durations } of availabilities) {
      const start = dateTime(startDateTime);
      add(rentalProductId, start?.date === date ? start.time : "", durations[0]!.durationId, durations[0]!.availability < 1);
    }
  }
  for (const [productId, lengths] of Object.entries(day.soldOutStartTimes)) {
    for (const [durationId, times] of Object.entries(lengths)) for (const time of times) add(Number(productId), time, Number(durationId), true);
  }
  return { rows: [...rows.values()], unreadable };
}

export type Selection = { today: string; from: string; query?: string; city: CityId; limit: number };

export function selectEvents(rows: readonly Row[], unreadable: number, sel: Selection) {
  const words = fold(sel.query ?? "").split(/\s+/).filter(Boolean);
  const found = rows
    .filter((r) => words.every((w) => fold(`${r.title} ${r.description ?? ""}`).includes(w)))
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`) || a.title.localeCompare(b.title));
  return {
    source: `BookSpot (the booking of ${NAMES[sel.city]})`,
    total: found.length,
    // The calendar drops today's sessions once they have begun.
    complete: sel.from > sel.today && unreadable === 0 && found.length <= sel.limit,
    unreadable,
    events: found.slice(0, sel.limit),
  };
}
