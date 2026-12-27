// Pure helpers that turn the classes of the sauna studios in Flexybox's public schedule into the command's rows.
import type { CityId } from "../../../../cities";

/**
 * The studios this CLI reads in each city: saunas that book their gus through Flexybox and sell a single ticket for it.
 * `tenant` is the studio's name at Flexybox (its booking at https://profile.flexybox.com/<tenant>/classes-new), and
 * `department` the id of its place there: a studio with places in several cities answers for one of them.
 */
export type Studio = { tenant: string; department: string; venue: string; address: string; url: string };
export const STUDIOS: Partial<Record<CityId, readonly Studio[]>> = {
  kbh: [
    // Not the Dóttir yoga classes for its members.
    { tenant: "saunahouse", department: "82c2fb25-fdc7-4479-990a-415212eb0fc4", venue: "Sauna House", address: "Dunkerquegade 31, 2150 Nordhavn", url: "https://saunahouse.dk/saunagus" },
  ],
  aarhus: [
    // Opens in early 2027 (its front page, 2026-12-27): no classes before that.
    { tenant: "saunahouse", department: "4af273d7-53b1-49a8-afff-b479097ebae6", venue: "Sauna House Aarhus Ø", address: "Helga Pedersens Gade 37, 8000 Aarhus C", url: "https://saunahouse.dk/saunagus-aarhus-oe" },
  ],
};
/** The studios as the answer's source names them. */
const NAMES: Partial<Record<CityId, string>> = {
  kbh: "Sauna House",
  aarhus: "Sauna House",
};
export const bookingUrl = (s: Studio) => `https://profile.flexybox.com/${s.tenant}/classes-new`;

type Text = string | null | undefined;
export type Class = {
  Id: string;
  ClassTypeName: string;
  ClassTypeDescription?: Text;
  StartTime: string;
  EndTime?: Text;
  MemberCount: number;
  MemberMax: number;
  LocationName?: Text;
  IsCanceled: boolean;
  IsBlocked?: boolean | null;
  DepartmentId: string;
  ProductPrice?: number | null;
  StoreUrl?: Text;
};

export type Row = {
  id: string;
  title: string;
  date: string;
  time: string | null;
  endTime: string | null;
  venue: string;
  address: string | null;
  area: CityId;
  priceDKK: number;
  free: false;
  priceText: string;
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

const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

/** Text on one line; null when empty. */
export function plain(s: Text): string | null {
  return (s ?? "").replace(/\s+/g, " ").trim() || null;
}

/** "2026-12-28T09:00:00" as its date and HH:MM, in the studio's own time; null when it is not one. */
export function dateTime(s: Text): { date: string; time: string } | null {
  const m = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d)/.exec(s?.trim() ?? "");
  return m && isRealDate(m[1]!) ? { date: m[1]!, time: `${m[2]}:${m[3]}` } : null;
}

/** A class kept for a group, or one for members only ("… for medlemmer", "kun for medlemmer", "exclusive for … members"). */
const NOT_PUBLIC = /(?<!\p{L})(?:priva(?:te|t)|medlem\p{L}*|members?)(?!\p{L})/iu;

/** One class as a row; null for one the command leaves out on purpose (private, members only, another place), "unreadable" for one it cannot read. */
export function toRow(studio: Studio, city: CityId, c: Class): Row | null | "unreadable" {
  // Another city's house first: what it cannot read there says nothing about this one.
  if (c.DepartmentId !== studio.department) return null;
  const title = plain(c.ClassTypeName);
  const start = dateTime(c.StartTime);
  if (!title || !start) return "unreadable";
  if (c.IsBlocked || NOT_PUBLIC.test(title)) return null;
  // No single ticket: members book it with their membership.
  if (!(typeof c.ProductPrice === "number" && c.ProductPrice > 0)) return null;
  const end = dateTime(c.EndTime);
  return {
    id: `${studio.tenant}-${c.Id}`,
    title,
    date: start.date,
    time: start.time,
    endTime: end?.date === start.date ? end.time : null,
    venue: studio.venue,
    address: studio.address,
    area: city,
    priceDKK: c.ProductPrice,
    free: false,
    priceText: `${c.ProductPrice} kr.`,
    soldOut: c.MemberMax > 0 && c.MemberCount >= c.MemberMax ? true : null,
    cancelled: c.IsCanceled,
    url: studio.url,
    ticketUrl: plain(c.StoreUrl) ?? bookingUrl(studio),
    description: plain(c.ClassTypeDescription),
  };
}

export type StudioAnswer = { studio: Studio; classes: readonly Class[] };
export type Selection = { today: string; from: string; to: string; query?: string; includeCancelled: boolean; city: CityId; limit: number };

export function selectEvents(answers: readonly StudioAnswer[], sel: Selection) {
  const words = fold(sel.query ?? "").split(/\s+/).filter(Boolean);
  const seen = new Set<string>();
  const rows: Row[] = [];
  let unreadable = 0;
  for (const { studio, classes } of answers) {
    for (const c of classes) {
      const row = toRow(studio, sel.city, c);
      if (row === "unreadable") {
        unreadable++;
        continue;
      }
      if (!row || seen.has(row.id)) continue;
      seen.add(row.id);
      if (row.date < sel.from || row.date > sel.to) continue;
      if (row.cancelled && !sel.includeCancelled) continue;
      if (!words.every((w) => fold(`${row.title} ${row.description ?? ""}`).includes(w))) continue;
      rows.push(row);
    }
  }
  rows.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`) || a.venue.localeCompare(b.venue));
  return {
    source: `Flexybox (the booking of ${NAMES[sel.city]})`,
    total: rows.length,
    // The schedule may drop today's classes once they have begun.
    complete: sel.from > sel.today && unreadable === 0 && rows.length <= sel.limit,
    unreadable,
    events: rows.slice(0, sel.limit),
  };
}
