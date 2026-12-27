// Pure helpers that turn the wine shop's products into the command's rows.
import { extractHtml } from "../runtime/html";

/** The shop's category for its tastings. One tasting stood outside it, so a date in the name counts too. */
export const TASTINGS = "planlagte-smagninger-aarhus";

export type Product = {
  id: number;
  name: string;
  permalink: string;
  description: string;
  prices: { price: string; currency_minor_unit: number };
  is_in_stock: boolean;
  categories: { slug: string }[];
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
  priceDKK: number | null;
  free: false | null;
  priceText: string | null;
  soldOut: true | null;
  cancelled: boolean;
  url: string;
  ticketUrl: string;
  description: string | null;
};

/** The pause between two requests. Tests change it. */
export const timing = { pauseMs: 1000 };

export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** The lines of an HTML text, its entities turned back into characters. */
export function textLines(html: string): string[] {
  const r = extractHtml(`<div>${html}</div>`, { lines: { css: "div", lines: true } });
  return r.ok ? (r.value.lines as string[]) : [];
}

const MONTHS = ["januar", "februar", "marts", "april", "maj", "juni", "juli", "august", "september", "oktober", "november", "december"];

/** The date in a name, "Inde i Varmen d. 9. Januar 2027", with the words that give it; null when it has none. */
export function dateIn(name: string): { date: string; words: string } | null {
  const m = /(?:\s+d\.?)?\s+(\d{1,2})\.\s*(\p{L}+)\s+(\d{4})(?!\d)/iu.exec(name);
  if (!m) return null;
  const date = `${m[3]}-${String(MONTHS.indexOf(m[2]!.toLowerCase()) + 1).padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return isRealDate(date) ? { date, words: m[0] } : null;
}

const hhmm = (h: string | undefined, m = "00") => (h ? `${h.padStart(2, "0")}:${m}` : null);
/** "kl. 19.00 til ca. 21.00", "kl 19.00 til ca 21". */
const HOURS = /\bkl\.?\s*(\d{1,2})(?:[.:](\d{2}))?(?:\s*(?:til|[-–])\s*(?:ca\.?\s*)?(\d{1,2})(?:[.:](\d{2}))?)?/i;

/** One product as a row; null for one with no date in its name. */
export function toRow(p: Product): Row | null {
  const name = textLines(p.name).join(" ");
  const day = dateIn(name);
  if (!day) return null;
  const lines = textLines(p.description);
  // "TID: Lørdag d. 27. januar 2027, kl. 14.00 til ca. 16.00": its date is now and then another tasting's, so only the hours count.
  const hours = HOURS.exec(lines.find((l) => /^tid:/i.test(l)) ?? "");
  // "STED: Butikken på Jægergårdsgade 32, 8000 Aarhus C", also spelt Jægergaardsgade
  const place = lines.find((l) => /^sted:/i.test(l))?.replace(/^sted:\s*/i, "");
  const [venue, ...address] = !place || /jægerg(?:å|aa)rdsgade/i.test(place) ? ["Smag Først", "Jægergårdsgade 32", "8000 Aarhus C"] : place.split(", ");
  // What the ticket is good for, the same on every tasting, ends the text.
  const end = lines.findIndex((l) => /^obs!/i.test(l));
  const text = lines.slice(0, end < 0 ? undefined : end).filter((l) => !/^(?:tid|sted):|^(?:info|program):$/i.test(l));
  const price = Number(p.prices.price) / 10 ** p.prices.currency_minor_unit;
  return {
    id: String(p.id),
    title: name.replace(day.words, ""),
    date: day.date,
    time: hhmm(hours?.[1], hours?.[2]),
    endTime: hhmm(hours?.[3], hours?.[4]),
    venue: venue!,
    address: address.join(", ") || null,
    area: "aarhus",
    ...(price > 0 ? { priceDKK: price, free: false, priceText: `${String(price).replace(".", ",")} kr.` } : { priceDKK: null, free: null, priceText: null }),
    soldOut: !p.is_in_stock || null,
    cancelled: /(?<!\p{L})(?:aflyst|udskudt)(?!\p{L})/iu.test(name),
    url: p.permalink,
    ticketUrl: p.permalink,
    description: text.join("\n") || null,
  };
}

export type Selection = { today: string; from: string; to: string; includeCancelled: boolean; limit: number; truncated: boolean };

export function selectEvents(products: readonly Product[], sel: Selection) {
  const rows: Row[] = [];
  let unreadable = 0;
  for (const p of products) {
    const row = toRow(p);
    if (!row) {
      // The year alone may be on a bottle; a tasting without a day is one that cannot be read.
      if (p.categories.some((c) => c.slug === TASTINGS)) unreadable++;
      continue;
    }
    if (row.date < sel.from || row.date > sel.to) continue;
    if (row.cancelled && !sel.includeCancelled) continue;
    rows.push(row);
  }
  rows.sort((a, b) => `${a.date} ${a.time ?? "99:99"}`.localeCompare(`${b.date} ${b.time ?? "99:99"}`));
  return {
    source: "Smag Først (smagfoerst.dk)",
    total: rows.length,
    // The shop keeps a tasting for days after it was held, so today's are all there; the past's may be gone.
    complete: sel.from >= sel.today && !sel.truncated && unreadable === 0 && rows.length <= sel.limit,
    unreadable,
    events: rows.slice(0, sel.limit),
  };
}
