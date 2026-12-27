// Pure helpers that turn a lecture in Folkeuniversitetet's programme, and its own page, into the command's row.
import { inCity, type CityId } from "../../../../cities";
import { extractHtml } from "../runtime/html";

/** The id of each city's programme: https://fuau.dk/aarhus/program/, and /emdrup/program/ for Copenhagen. Herning has a third. */
export const AREAS: Partial<Record<CityId, number>> = { kbh: 2, aarhus: 1 };

/** About one request a second: an answer takes some 0.2 s. A run that reads for longer than `maxMs` stops there. */
export const timing = { pauseMs: 800, maxMs: 200_000 };

export type Product = {
  id: number;
  name: string;
  urlName: string;
  areaUrlName: string;
  categoryName: string | null;
  teaser: string | null;
  description: string | null;
  events: number;
  startDate: string | null;
  endDate: string | null;
  locationSummary: string | null;
  cancelled: boolean;
  admissionClosed: boolean;
  buttonLink: string | null;
};
export type Detail = {
  description: string | null;
  note: string | null;
  priceSummary: string | null;
  prices: { type: string; description: string; value: string }[];
  courses: { available: number; events: { location: { name: string | null; address: string | null; postalCode: number | null; city: string | null } | null }[] }[];
};

export type Row = {
  id: string;
  title: string;
  category: string | null;
  date: string;
  time: string;
  endTime: string;
  venue: string | null;
  address: string;
  area: CityId;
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

const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const line = (s: string | null | undefined): string | null => (s ?? "").replace(/\s+/g, " ").trim() || null;
const linesOf = (html: string | null): string[] => {
  const got = extractHtml(`<div id="text">${html ?? ""}</div>`, { lines: { css: "#text", lines: true } });
  return got.ok ? (got.value.lines as string[]) : [];
};

/** A livestream has no place to go to: "Streames live på Teams", "Streames på YouTube". */
export const isStream = (p: Pick<Product, "locationSummary">): boolean => /^stream/i.test(p.locationSummary ?? "");

/** The day and the hours of what is held once; "course" for several meetings or days, null when they cannot be read. */
export function whenOf(p: Pick<Product, "events" | "startDate" | "endDate">): { date: string; time: string; endTime: string } | "course" | null {
  if (p.events !== 1) return "course";
  const [from, to] = [p.startDate, p.endDate].map((s) => /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(s ?? ""));
  if (!from || !to || !isRealDate(from[1]!)) return null;
  return from[1] === to[1] ? { date: from[1]!, time: from[2]!, endTime: to[2]! } : "course";
}

export const matches = (p: Product, query: string | undefined): boolean => {
  const text = fold([p.name, p.teaser, p.categoryName, p.description].join(" "));
  return fold(query ?? "").split(/\s+/).every((w) => text.includes(w));
};

/** "1.600,00 kr." in kroner. */
const kroner = (value: string | undefined): number | null => {
  const m = /^(\d[\d.]*)(?:,(\d{2}))? kr\.$/.exec(value ?? "");
  return m && Number(`${m[1]!.replaceAll(".", "")}.${m[2] ?? "00"}`);
};

export function priceOf(d: Pick<Detail, "prices" | "priceSummary">): Pick<Row, "priceDKK" | "free" | "priceText"> {
  const priceDKK = kroner(d.prices.find((p) => p.type === "Normal")?.value);
  const words = d.prices.map((p) => `${p.type === "Normal" ? "" : `${p.description.toLowerCase()} `}${p.value.replace(",00", "")}`).join(", ");
  return { priceDKK, free: priceDKK === null ? null : priceDKK === 0, priceText: line(d.priceSummary) ?? (priceDKK === 0 ? "Gratis" : line(words)) };
}

/** "AU, bygning 1530, lokale G122" by the name people know: AU is Aarhus Universitet, whose Campus Emdrup is in Copenhagen. */
const venueOf = (name: string | null): string | null => line(name)?.replace(/^AU, (?=Campus)/, "").replace(/^AU,/, "Aarhus Universitet,") ?? null;

/** A lecture as a row; "elsewhere" when it is held outside the city, null when its page gives no place with a postcode. */
export function toRow(p: Product, when: { date: string; time: string; endTime: string }, d: Detail, city: CityId): Row | "elsewhere" | null {
  const place = d.courses[0]!.events[0]?.location;
  const own = inCity(city, place?.postalCode);
  if (!place || own === null) return null;
  if (!own) return "elsewhere";
  return {
    id: String(p.id),
    title: line(p.name)!,
    category: line(p.categoryName),
    ...when,
    venue: venueOf(place.name),
    // now and then the street's field has the town too: "Kystpromenaden 2, 8000 Aarhus"
    address: [line(place.address), place.address?.includes(String(place.postalCode)) ? null : line(`${place.postalCode} ${place.city ?? ""}`)].filter(Boolean).join(", "),
    area: city,
    ...priceOf(d),
    // no seat left: the site then says "Venteliste"
    soldOut: p.admissionClosed || d.courses[0]!.available === 0 || null,
    cancelled: p.cancelled,
    url: `https://fuau.dk/${p.areaUrlName}/program/${p.urlName}`,
    ticketUrl: line(p.buttonLink),
    description: [line(p.teaser), ...linesOf(d.description), line(d.note)].filter(Boolean).join("\n") || null,
  };
}
