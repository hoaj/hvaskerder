// Pure helpers that turn a match of the league's programme, and the match's own page, into the command's row.
import { inCity, type CityId } from "../../../../cities";

const ORIGIN = "https://volleyligaen.dk";
/** The pause before each match's page. Tests change it. */
export const timing = { pauseMs: 1000 };

/** The two halves of the league, as the site's paths name them. The lower divisions are on another site, and not read. */
export const LEAGUES = ["herrer", "kvinder"] as const;
export type League = (typeof LEAGUES)[number];
/** Each city's clubs in the league, by the programme's names for them. A club that goes up or down is a line here. */
export const CLUBS = {
  kbh: { herrer: ["Amager Volley"], kvinder: [] },
  aarhus: { herrer: ["ASV Elite"], kvinder: ["ASV Elite"] },
} as const satisfies Partial<Record<CityId, Record<League, readonly string[]>>>;
export type ClubCity = keyof typeof CLUBS;

/** A match as the programme lists it: its day without a year, its teams, and the script that opens its page. */
export type Match = { when: string; teams: string[]; open: string };
/** The match's own page: its box of labels and values. */
export type Page = { info: { label: string; lines: string[] }[] };

export type Row = {
  id: string;
  title: string;
  date: string;
  time: string | null;
  endTime: null;
  venue: string;
  address: string;
  area: ClubCity;
  priceDKK: null;
  free: null;
  priceText: null;
  soldOut: null;
  cancelled: false;
  url: string;
  ticketUrl: null;
  description: string;
};

export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
const DAY = 86_400_000;
const plusDays = (date: string, n: number): string => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** Danish letters the site has written out as the two bytes they are in UTF-8 ("BrÃ¸ndby VK", beside "Brøndby VK"). */
const BROKEN: Record<string, string> = { "Ã¦": "æ", "Ã¸": "ø", "Ã¥": "å", "Ã†": "Æ", "Ã˜": "Ø", "Ã…": "Å", "Ã©": "é" };
export const mended = (s: string): string => s.replace(/Ã./gu, (m) => BROKEN[m] ?? m).trim();

/**
 * The day of `09-01 14:30`, which names no year: the one it is on next. A match may stay among the coming ones for some
 * weeks after its day, until its score is in, so a day up to 60 days back is this season's. "none" for a match without
 * a day, which the site shows as the first second of 1970 (`01-01 00:00`); null for any other text.
 */
export function dayOf(when: string, today: string): string | "none" | null {
  const m = /^(\d{2})-(\d{2}) (\d{2}:\d{2})$/.exec(when);
  if (!m) return null;
  if (when === "01-01 00:00") return "none";
  const year = Number(today.slice(0, 4));
  return [year - 1, year, year + 1].map((y) => `${y}-${m[2]}-${m[1]}`).find((d) => isRealDate(d) && d >= plusDays(today, -60)) ?? null;
}

/** The match's name in its page's address: `asv-elite-holte-if-2027-01-09`. The day in it is the first one it had, not always the one it has. */
export const pageOf = (m: Match): string | null => /\/kampe\/([a-z0-9-]+)\//.exec(m.open)?.[1] ?? null;

const infoOf = (p: Page, label: string): string[] => p.info.find((i) => i.label.replace(/:$/, "").toLowerCase() === label)?.lines ?? [];

/** A club's home match as a row; "elsewhere" for one in a hall outside the city, "none" for one without a day, null for one whose start or hall is not given. */
export function toRow(id: string, m: Match, p: Page, league: League, city: ClubCity): Row | "elsewhere" | "none" | null {
  const start = /^(\d{2})\/(\d{2})-(\d{4}) kl\. (\d{2}:\d{2})$/.exec(infoOf(p, "tidspunkt")[0] ?? "");
  if (start?.[3] === "1970") return "none";
  const date = start && `${start[3]}-${start[2]}-${start[1]}`;
  // the hall, its street and its town, then the country
  const [venue, ...rest] = infoOf(p, "spillested").map(mended);
  const town = rest.findIndex((l) => /^\d{4} \p{L}/u.test(l));
  if (!date || !isRealDate(date) || !venue || town < 1) return null;
  if (!inCity(city, rest[town]!.slice(0, 4))) return "elsewhere";
  const [home, away] = m.teams.map(mended);
  return {
    id: infoOf(p, "kampnummer")[0] ?? id,
    // a club's men and women have the same name, and may play on the same day
    title: `${home} – ${away} (${league})`,
    date,
    time: start[4] === "00:00" ? null : start[4]!,
    endTime: null,
    venue,
    address: `${rest.slice(0, town).join(" ")}, ${rest[town]}`.replace(/Århus/g, "Aarhus").replace(/(?<= )Alle(?= \d)/, "Allé"),
    area: city,
    // the site names no price and no ticket shop, and does not say that it is free
    priceDKK: null,
    free: null,
    priceText: null,
    soldOut: null,
    // the site has no word for a called-off match: one postponed loses its day, and gets a new one
    cancelled: false,
    url: `${ORIGIN}/kampe/${id}/`,
    ticketUrl: null,
    description: `Volleyball for ${league === "herrer" ? "mænd" : "kvinder"}: ${mended(infoOf(p, "række")[0] ?? `Volleyligaen ${league}`)}`,
  };
}
