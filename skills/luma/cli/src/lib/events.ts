// Pure helpers that turn the luma program's events and event pages into the command's rows.
import { inCity, type CityId } from "../../../../cities";
import type { Detail, Event } from "./luma";

/**
 * What Luma has for each city: `city`, Luma's word for it in its search (the events near its centre), and `calendars` of
 * hosts there whose events the search may leave out. Copenhagen is the only Danish city Luma's search knows by name.
 */
export const LISTS: Partial<Record<CityId, { city: string; calendars: { id: string; name: string }[] }>> = {
  kbh: {
    city: "copenhagen",
    calendars: [
      { id: "cal-b85oWKGMhn8kPzc", name: "Kani Events (Kani bakery, Frederiksberg)" },
      { id: "cal-pem3s3a3N2qdjDJ", name: "Dear World (runs, quizzes, bar nights)" },
      { id: "cal-YL5ucbimhmz6nn0", name: "Zoku Copenhagen (rooftop)" },
      { id: "cal-hOZyzYzlFUNlYh2", name: "Film Society Denmark (Kino Klub, a film discussion club at Park Bio)" },
    ],
  },
};
/** The most pages (of 50 events) read of one list in a run. */
export const MAX_PAGES = 4;

type Text = string | null | undefined;

export type Row = {
  id: string;
  title: string;
  date: string;
  time: string | null;
  endTime: string | null;
  venue: string;
  address: string | null;
  point: { lat: number; lng: number } | null;
  area: CityId;
  priceDKK: number | null;
  free: boolean | null;
  priceText: string | null;
  soldOut: true | null;
  cancelled: boolean;
  categories: string[];
  url: string;
  ticketUrl: string | null;
  description: string | null;
};

export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

const CPH = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Copenhagen", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** An instant (`2026-12-22T06:00:00.000Z`) as its Copenhagen date and clock time; null when it does not parse. */
export function copenhagen(iso: Text): { date: string; time: string } | null {
  const t = Date.parse(iso ?? "");
  if (Number.isNaN(t)) return null;
  const [date, time] = CPH.format(t).split(" ");
  return { date: date!, time: time! };
}

/** The Danish postcode in an address (`Kani, Vesterbrogade 196, 1800 Frederiksberg, Denmark`), or null. */
export function postcodeOf(full: Text): number | null {
  const all = [...(full ?? "").matchAll(/(?:^|,\s*)(\d{4})\s+\p{L}/gu)];
  return all.length ? Number(all.at(-1)![1]) : null;
}

/** Where an event is: its place's name, its address without the name and the country, its point. */
export function placeOf(e: Pick<Event, "venue">): { venue: string; address: string | null; point: Row["point"] } | null {
  const v = e.venue;
  // An address the host typed is in `name` alone.
  const full = (v?.fullAddress || v?.name || "").replace(/,\s*(?:Denmark|Danmark)\s*$/i, "").trim();
  const name = (v?.fullAddress && v.name?.trim()) || full.split(",")[0]?.trim() || "";
  if (!name) return null;
  const rest = full.startsWith(`${name},`) ? full.slice(name.length + 1).trim() : full;
  // A place that is a street address itself keeps its street: "Amagerfælledvej 108, 2300 København".
  const address = /^\d{4}\s/.test(rest) ? full : rest;
  const point = v && v.latitude !== null && v.longitude !== null ? { lat: v.latitude, lng: v.longitude } : null;
  return { venue: name, address: address || null, point };
}

/** In the city: a place in Denmark (not online) whose address has a postcode of the city's. */
export function isInside(e: Pick<Event, "locationType" | "venue">, city: CityId): boolean {
  const v = e.venue;
  if (e.locationType !== "offline" || !v) return false;
  if (v.countryCode && v.countryCode !== "DK") return false;
  return inCity(city, postcodeOf(v.fullAddress || v.name)) === true;
}

const kr = (n: number) => n.toLocaleString("da-DK", { maximumFractionDigits: 2 });
/**
 * Luma's ticket price: free to register is free; a price in kroner is its lowest ticket's, with the range in the text.
 * `flexible`: the guest pays what they like from the lowest price.
 */
export function priceOf(e: Pick<Event, "isFree" | "priceMin" | "priceMax" | "currency">, flexible = false): Pick<Row, "priceDKK" | "free" | "priceText"> {
  const cur = e.currency?.toUpperCase() ?? null;
  // isFree: the cheapest ticket is free; dearer ones may stand beside it.
  if (e.isFree) {
    const top = e.priceMax && e.priceMax > 0 ? `${kr(e.priceMax)} ${cur === "DKK" || !cur ? "kr." : cur}` : null;
    return { priceDKK: 0, free: true, priceText: top ? `Gratis eller op til ${top}` : "Gratis" };
  }
  const min = e.priceMin;
  if (min === null || !cur) return { priceDKK: null, free: null, priceText: null };
  if (cur !== "DKK") return { priceDKK: null, free: false, priceText: `${kr(min)} ${cur}` };
  const max = e.priceMax !== null && e.priceMax > min ? e.priceMax : null;
  const priceText = flexible ? `Fra ${kr(min)} kr. (betal hvad du vil)` : max ? `${kr(min)}-${kr(max)} kr.` : `${kr(min)} kr.`;
  return { priceDKK: min, free: min > 0 ? false : null, priceText };
}

/** The tickets a guest can pick: the available ones, or all when none is (a sold-out event). */
const openTickets = (d: Pick<Detail, "ticketTypes">) => {
  const available = d.ticketTypes.filter((t) => t.available);
  return available.length ? available : d.ticketTypes;
};
/** Every ticket a guest can pick needs a membership of the host's calendar: not for hvaskerder. A member discount beside a ticket for all is fine. */
export function membersOnly(d: Pick<Detail, "ticketTypes">): boolean {
  const open = openTickets(d);
  return open.length > 0 && open.every((t) => t.membersOnly);
}

// A host that calls an event off often says so in its title: "CANCELLED: Run club", "Quiz night (aflyst)".
const CANCELLED = /^\s*[(\[]?\s*(?:cancel+ed|aflyst)\b\s*[)\]]?\s*[-–—:!|]*\s*|\s*(?:[-–—:|]\s*|[(\[]\s*)(?:cancel+ed|aflyst)\b[^)\]]*[)\]]?[\s!.]*$/iu;
export function statusOf(raw: string): { title: string; cancelled: boolean } {
  const m = CANCELLED.exec(raw);
  return m ? { title: (raw.slice(0, m.index) + raw.slice(m.index + m[0].length)).trim(), cancelled: true } : { title: raw.trim(), cancelled: false };
}

/** An event as a row without what only its page gives; null when its start, its title or its place cannot be read. */
export function toRow(e: Event, city: CityId): Row | null {
  const start = copenhagen(e.startUtc);
  const { title, cancelled } = statusOf(e.name ?? "");
  const place = placeOf(e);
  if (!start || !title || !place) return null;
  const endAt = Date.parse(e.endUtc ?? "");
  const startAt = Date.parse(e.startUtc);
  // An event of more than a day is a row on its first day, with no end.
  const end = endAt > startAt && endAt - startAt <= 24 * 3600_000 ? copenhagen(e.endUtc) : null;
  return {
    id: e.id,
    title,
    date: start.date,
    time: start.time,
    endTime: end?.time ?? null,
    ...place,
    area: city,
    ...priceOf(e),
    soldOut: e.registration === "sold-out" ? true : null,
    cancelled,
    categories: [],
    url: e.url,
    ticketUrl: e.url,
    description: null,
  };
}

/** The row with what the event's own page adds: its text, Luma's categories, its tickets' price, and sold out when the page says so. */
export function withDetail(row: Row, d: Detail): Row {
  const open = openTickets(d);
  return {
    ...row,
    description: d.description?.replace(/\s+/g, " ").trim() || null,
    categories: d.categories.filter(Boolean),
    soldOut: row.soldOut ?? (d.soldOut ? true : null),
    // The list's price may be the members' ticket: unknown rather than a price not everyone can get.
    ...(open.some((t) => t.membersOnly) ? { priceDKK: null, free: null, priceText: null } : priceOf(d, open.some((t) => t.flexible))),
  };
}

export type Selection = { today: string; from: string; to: string; city: CityId; includeCancelled: boolean };

/** The period's rows in the city, each event once, soonest first, and how many events could not be read. */
export function candidates(events: readonly Event[], sel: Selection): { rows: Row[]; unreadable: number } {
  const seen = new Set<string>();
  const rows: Row[] = [];
  let unreadable = 0;
  for (const e of events) {
    // A link to an event on another site: Luma has no page, price or end for it, so who may come cannot be told.
    if (e.external) continue;
    if (e.visibility === "members-only") continue;
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    const start = copenhagen(e.startUtc);
    // An event dated outside the period says nothing about it; online and far-away events are no rows.
    if (start && (start.date < sel.from || start.date > sel.to)) continue;
    if (start && !isInside(e, sel.city)) continue;
    const row = toRow(e, sel.city);
    if (!row) {
      unreadable++;
      continue;
    }
    if (row.cancelled && !sel.includeCancelled) continue;
    rows.push(row);
  }
  rows.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`) || a.id.localeCompare(b.id));
  return { rows, unreadable };
}

export const matches = (row: Row, query: string | undefined) => {
  const words = fold(query ?? "").split(/\s+/).filter(Boolean);
  const text = fold(`${row.title} ${row.description ?? ""}`);
  return words.every((w) => text.includes(w));
};
