// What the command makes of race result's answers: which events are the city's, and one row per race.
import { CITIES, inCity, type CityId } from "../../../../cities";

export const ORIGIN = "https://my.raceresult.com";

/** The box of the map the list is asked for, west,south,east,north: the city's map on hvaskerder. */
export const BOXES: Record<CityId, string> = {
  kbh: "12.42,55.58,12.77,55.75",
  aarhus: "9.64,55.89,10.7,56.43",
  svendborg: "10,54.86,11.25,55.31",
};

export interface ListEvent {
  id: number;
  name: string;
  eventTypeName?: string | null;
  dateFrom: string;
  dateTo?: string | null;
  location?: string | null;
  distances?: string | null;
}
export interface Page {
  name: string;
  eventStatus?: string | null;
  location?: { name?: string | null; address?: { streetAddress?: string | null; addressLocality?: string | null; postalCode?: string | null } | null } | null;
  organizer?: { name?: string | null } | null;
}
export interface Fee {
  RegStart?: string | null;
  RegEnd?: string | null;
  Fee: number;
  Currency?: string | null;
}
export interface Contest {
  Name: string;
  Start?: string | null;
  EntryFees?: Fee[] | null;
  SlotsLeft?: number | null;
}
export interface Registration {
  Registrations?: { Contests?: Contest[] | null }[] | null;
}

/** A name written all in capitals, as many organisers do, in title case: "CPH URBAN NEW YEAR HALF" is "Cph Urban New Year Half". */
export const titleOf = (name: string): string =>
  /\p{Ll}/u.test(name) ? name.trim() : name.trim().toLocaleLowerCase("da").replace(/(^|[\s(/-])(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase("da"));

/** A test set up by the organiser or the timer, not a race: "Test event", "Test - Medlemsweekend". */
export const isTest = (name: string): boolean => /^test\b/i.test(name.trim());

const norm = (s: string) => s.toLocaleLowerCase("da").replace(/\s+/g, " ").trim();
/** The postcode decides; without one, the town the page or the list names. */
export function isIn(city: CityId, postcode: string | null | undefined, towns: (string | null | undefined)[]): boolean {
  const byCode = inCity(city, postcode?.trim() || null);
  if (byCode !== null) return byCode;
  const own = CITIES[city].towns.map(norm);
  return towns.some((t) => t && own.some((o) => norm(t) === o || norm(t).startsWith(`${o} `) || norm(t).startsWith(`${o},`)));
}

const clock = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Copenhagen", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** "2026-12-31T09:00:00+01:00" as Copenhagen's day and clock; null for none or the form's empty "0001-01-01T00:00:00Z". */
export function copenhagen(start: string | null | undefined): { date: string; time: string } | null {
  if (!start || start.startsWith("0001-")) return null;
  const t = Date.parse(start);
  if (Number.isNaN(t)) return null;
  const [date, time] = clock.format(new Date(t)).split(" ");
  return date && time ? { date, time } : null;
}

const SPORTS: Record<string, string> = {
  running: "Løb",
  "trail running": "Løb",
  "cross-country": "Løb",
  walking: "Gang",
  cycling: "Cykling",
  "mountain bike": "Cykling",
  cyclocross: "Cykling",
  "bike tour": "Cykling",
  triathlon: "Triatlon",
  duathlon: "Duatlon",
  swimming: "Svømning",
  "obstacle run": "Forhindringsløb",
};
export const categoryOf = (sport: string | null | undefined): string[] => {
  if (!sport?.trim() || /^other$/i.test(sport.trim())) return [];
  return [SPORTS[sport.trim().toLowerCase()] ?? sport.trim()];
};

/** The fees one can sign up for at `now`, in DKK. */
function openFees(contests: Contest[], now: number): number[] {
  // the form's empty date, "0001-01-01T00:00:00Z", as for a start: no bound
  const set = (t: string | null | undefined) => (t && !t.startsWith("0001-") && !Number.isNaN(Date.parse(t)) ? Date.parse(t) : null);
  return contests.flatMap((c) =>
    (c.EntryFees ?? [])
      .filter((f) => (f.Currency || "DKK") === "DKK" && (set(f.RegStart) ?? -Infinity) <= now && now < (set(f.RegEnd) ?? Infinity))
      .map((f) => f.Fee),
  );
}
const kr = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2).replace(".", ",")} kr.`;

export interface Row {
  id: string;
  title: string;
  date: string;
  time: string | null;
  endTime: null;
  venue: string | null;
  address: string | null;
  area: CityId;
  categories: string[];
  sport: string | null;
  distances: { name: string; time: string | null }[];
  organiser: string | null;
  free: boolean | null;
  priceMinDKK: number | null;
  priceMaxDKK: number | null;
  priceText: string | null;
  registrationOpen: boolean;
  soldOut: boolean;
  cancelled: boolean;
  url: string;
  ticketUrl: string | null;
  description: string | null;
}

/** One row per race on its first day, at its first start that day; each distance and its start go in the text. */
export function toRow(e: ListEvent, page: Page, reg: Registration, city: CityId, now: number): Row {
  const contests = (reg.Registrations ?? []).flatMap((r) => r.Contests ?? []);
  // a form per kind of sign-up (one person, a team) lists the same contests again
  const seen = new Set<string>();
  const distances = contests
    .map((c) => ({ name: c.Name.trim(), start: copenhagen(c.Start) }))
    .filter((d) => d.name && !seen.has(`${d.name}\n${d.start?.date}T${d.start?.time}`) && seen.add(`${d.name}\n${d.start?.date}T${d.start?.time}`));
  const times = distances.flatMap((d) => (d.start?.date === e.dateFrom ? [d.start.time] : [])).sort();
  const fees = openFees(contests, now);
  const allFees = contests.flatMap((c) => (c.EntryFees ?? []).map((f) => f.Fee));
  const a = page.location?.address;
  const street = a?.streetAddress?.trim();
  const address = street ? [street, [a?.postalCode?.trim(), a?.addressLocality?.trim()].filter(Boolean).join(" ")].filter(Boolean).join(", ") : null;
  const organiser = page.organizer?.name?.trim() || null;
  const min = fees.length ? Math.min(...fees) : null;
  const max = fees.length ? Math.max(...fees) : null;
  const named = distances.map((d) => (d.start ? `${d.name} (${d.start.time})` : d.name));
  const description = [
    named.length ? `Distancer: ${named.join(", ")}.` : e.distances ? `Distancer: ${e.distances.split(",").filter(Boolean).join(", ")}.` : null,
    organiser ? `Arrangør: ${organiser}.` : null,
  ].filter(Boolean).join("\n") || null;
  const registration = `${ORIGIN}/${e.id}/registration`;
  return {
    id: String(e.id),
    title: titleOf(e.name),
    date: e.dateFrom,
    time: times[0] ?? null,
    endTime: null,
    venue: page.location?.name?.trim() || null,
    address,
    area: city,
    categories: categoryOf(e.eventTypeName),
    sport: e.eventTypeName?.trim() || null,
    distances: distances.map((d) => ({ name: d.name, time: d.start?.date === e.dateFrom ? d.start.time : null })),
    organiser,
    free: allFees.length > 0 && allFees.every((f) => f === 0) ? true : allFees.some((f) => f > 0) ? false : null,
    priceMinDKK: min,
    priceMaxDKK: max,
    priceText: min === null || max === null ? null : min === max ? kr(min) : `${kr(min)} - ${kr(max)}`,
    registrationOpen: fees.length > 0,
    soldOut: contests.length > 0 && contests.every((c) => c.SlotsLeft === 0),
    cancelled: /cancelled|postponed/i.test(page.eventStatus ?? ""),
    url: contests.length ? registration : `${ORIGIN}/${e.id}/`,
    ticketUrl: contests.length ? registration : null,
    description,
  };
}
