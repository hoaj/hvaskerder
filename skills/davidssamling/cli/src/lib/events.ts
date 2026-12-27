// Pure helpers that turn a date in Davids Samling's calendar into the command's row.
import { extractHtml } from "../runtime/html";

export const ORIGIN = "https://www.davidmus.dk";
/** The museum's company in Understory, its booking system. */
export const COMPANY = "c4149a85003a4785884a2b8afa665b60";

export type Entry = { id: number; name: string; formattedDateTime: string; description?: string | null; collection: string; url: string; requestFreeTourUrl?: string | null };
/** A time in the booking system. */
export type Time = { id: string; date: string; time: string; endTime: string | null; seatsLeft: number; price: number | null };
export type Contact = { companyName: string; streetName: string; streetNumber: string; zipPostalCode: string; city: string };

export type Row = {
  id: string;
  title: string;
  type: string;
  date: string;
  time: string;
  endTime: string | null;
  venue: string;
  address: string;
  area: "kbh";
  priceDKK: 0 | null;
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
const line = (s: string | null | undefined): string | null => (s ?? "").replace(/\s+/g, " ").trim() || null;
const textOf = (html: string | null | undefined): string => {
  const got = extractHtml(`<div id="text">${html ?? ""}</div>`, { lines: { css: "#text", lines: true } });
  return got.ok ? (got.value.lines as string[]).join("\n") : "";
};
const says = (e: Entry, word: string): boolean => new RegExp(`(?<!\\p{L})${word}(?!\\p{L})`, "iu").test(e.name);
export const isCancelled = (e: Entry): boolean => says(e, "aflyst");

/** Null when the date cannot be read. */
export function toRow(e: Entry, c: Contact): Row | null {
  const [, date, time] = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(e.formattedDateTime) ?? [];
  const title = line(e.name);
  if (!title || !date || !isRealDate(date)) return null;
  // «Gratis Omvisninger»; the museum's calendar says nothing of what a talk costs
  const free = /^gratis(?!\p{L})/iu.test(e.collection) || null;
  return {
    // a tour given twice a day has one id
    id: `${e.id}-${date}-${time!.replace(":", "")}`,
    title,
    type: e.collection,
    date,
    time: time!,
    endTime: null,
    venue: c.companyName,
    address: `${c.streetName} ${c.streetNumber}, ${c.zipPostalCode} ${c.city}`,
    area: "kbh",
    priceDKK: free && 0,
    free,
    priceText: free && "Gratis",
    soldOut: says(e, "udsolgt") || null,
    cancelled: isCancelled(e),
    url: `${ORIGIN}${e.url}`,
    ticketUrl: line(e.requestFreeTourUrl),
    description: textOf(e.description) || null,
  };
}

/**
 * The row with what the booking system says of it: when it ends, whether it is full, and what a talk costs. Its time
 * there is the one of the tour its link names; a talk has no link in the calendar, so its time is the only one that starts then.
 */
export function booked(r: Row, times: Time[]): Row {
  const own = /\/experience\/([\w-]+)/.exec(r.ticketUrl ?? "")?.[1];
  const found = times.filter((t) => t.date === r.date && t.time === r.time && (!own || t.id === own));
  if (found.length !== 1) return r;
  const { endTime, seatsLeft, price } = found[0]!;
  return { ...r, endTime, soldOut: r.soldOut || seatsLeft <= 0 || null, priceText: r.priceText ?? (price ? `Fra ${price} kr.` : null) };
}

export const matches = (r: Row, query: string | undefined): boolean => {
  const text = fold(`${r.title} ${r.type} ${r.description ?? ""}`);
  return fold(query ?? "").split(/\s+/).every((w) => text.includes(w));
};
