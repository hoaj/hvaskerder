// Pure helpers that turn a date in Davids Samling's calendar into the command's row.
import { extractHtml } from "../runtime/html";

export const ORIGIN = "https://www.davidmus.dk";

export type Entry = { id: number; name: string; formattedDateTime: string; description?: string | null; collection: string; url: string; requestFreeTourUrl?: string | null };
export type Contact = { companyName: string; streetName: string; streetNumber: string; zipPostalCode: string; city: string };

export type Row = {
  id: string;
  title: string;
  type: string;
  date: string;
  time: string;
  endTime: null;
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

export const matches = (r: Row, query: string | undefined): boolean => {
  const text = fold(`${r.title} ${r.type} ${r.description ?? ""}`);
  return fold(query ?? "").split(/\s+/).every((w) => text.includes(w));
};
