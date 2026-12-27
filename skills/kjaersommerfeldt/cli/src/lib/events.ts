// Pure helpers that turn the cards of the wine shop's list of tastings into the command's rows.
import { inCity, type CityId } from "../../../../cities";

const ORIGIN = "https://www.kjaersommerfeldt.dk";

/** The shop's list for each city, at /smagninger/<town>/<id>/. It has one for Odense too. */
export const LISTS: Partial<Record<CityId, { town: string; id: string }>> = {
  kbh: { town: "koebenhavn", id: "c-67508" },
  aarhus: { town: "aarhus", id: "c-67507" },
};

type Text = string | null;
export type Card = { href: Text; title: Text; kind: Text; text: Text; place: Text; date: Text; hours: Text; price: Text; button: Text };

export type Row = {
  id: string;
  title: string;
  date: string;
  time: string | null;
  endTime: string | null;
  venue: string | null;
  address: string | null;
  area: CityId;
  priceDKK: number | null;
  free: boolean | null;
  priceText: string | null;
  soldOut: true | null;
  cancelled: boolean;
  url: string;
  ticketUrl: string;
  description: string | null;
};

export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const MONTHS = ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

/** "Friday, 08 January 2027" or "lørdag, 1. maj 2027" (the page has both, card by card) as YYYY-MM-DD. */
export function dateOf(text: Text): string | null {
  const m = /(\d{1,2})\.? (\p{L}{3})\p{L}* (\d{4})$/u.exec(text ?? "");
  if (!m) return null;
  const month = MONTHS.indexOf(m[2]!.toLowerCase().replace("may", "maj").replace("oct", "okt")) + 1;
  const date = `${m[3]}-${String(month).padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return isRealDate(date) ? date : null;
}

const idOf = (href: Text) => /\/p-(\d+)\/$/.exec(href ?? "")?.[1];

export const isReadable = (c: Card): boolean => !!idOf(c.href) && !!c.title && !!dateOf(c.date);

/** The title without its own date: "Champagnesmagning 8/1-27 i Aarhus" on 8 January 2027. */
function titleOf(title: string, date: string): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return title.replace(new RegExp(` ${d}/${m}(?:-${y % 100})?(?!\\d)`), "");
}

/** The shop's wine courses (WSET): several days with an exam, sold as one. */
const COURSE = /^kursus|(?<!\p{L})WSET(?!\p{L})/iu;

/** One card as a row; null for one left out on purpose (a course, another city), "unreadable" for one it cannot read. */
export function toRow(c: Card, city: CityId): Row | null | "unreadable" {
  if (COURSE.test(c.kind ?? "") || COURSE.test(c.title ?? "")) return null;
  const id = idOf(c.href);
  const date = dateOf(c.date);
  if (!id || !c.title || !date) return "unreadable";
  // "Turbinehallen, Kalkværksvej 12, 8000 Aarhus"
  const [venue, ...address] = (c.place ?? "").split(", ");
  if (inCity(city, /(?<!\d)\d{4}(?!\d)/.exec(address.join(" "))?.[0]) === false) return null;
  const [time, endTime] = c.hours?.match(/\d{2}:\d{2}/g) ?? [];
  const priceDKK = /^\d[\d.]*(?:,\d\d)?$/.test(c.price ?? "") ? Number(c.price!.replaceAll(".", "").replace(",", ".")) : null;
  const url = `${ORIGIN}${c.href}`;
  return {
    id,
    title: titleOf(c.title, date),
    date,
    time: time ?? null,
    endTime: endTime ?? null,
    venue: venue || null,
    address: address.join(", ") || null,
    area: city,
    priceDKK,
    free: priceDKK === null ? null : priceDKK === 0,
    priceText: priceDKK === null ? null : `${c.price} kr.`,
    soldOut: /udsolgt/i.test(c.button ?? "") || null,
    cancelled: /(?<!\p{L})(?:aflyst|udskudt)(?!\p{L})/iu.test(c.title),
    url,
    ticketUrl: url,
    description: c.text || null,
  };
}

export type Selection = { today: string; from: string; to: string; includeCancelled: boolean; city: CityId; limit: number };

export function selectEvents(cards: readonly Card[], sel: Selection) {
  const rows: Row[] = [];
  let unreadable = 0;
  for (const c of cards) {
    const row = toRow(c, sel.city);
    if (row === "unreadable") {
      // A tasting dated outside the period says nothing about it.
      const date = dateOf(c.date);
      if (!date || (date >= sel.from && date <= sel.to)) unreadable++;
      continue;
    }
    if (!row || row.date < sel.from || row.date > sel.to) continue;
    if (row.cancelled && !sel.includeCancelled) continue;
    rows.push(row);
  }
  rows.sort((a, b) => `${a.date} ${a.time ?? "99:99"}`.localeCompare(`${b.date} ${b.time ?? "99:99"}`));
  return {
    source: "Kjær & Sommerfeldt (kjaersommerfeldt.dk)",
    total: rows.length,
    // The list is of upcoming tastings, and may drop today's once it has begun. With no card at all, an empty list and
    // one that could not be filled look the same.
    complete: sel.from > sel.today && unreadable === 0 && rows.length <= sel.limit && cards.length > 0,
    unreadable,
    events: rows.slice(0, sel.limit),
  };
}
