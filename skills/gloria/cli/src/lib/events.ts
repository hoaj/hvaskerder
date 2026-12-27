// Pure helpers that turn Gloria's full programme into the command's rows, one per showing.

export const VENUE = "Gloria Biograf";
export const ADDRESS = "Rådhuspladsen 59, 1550 København V";

export type Row = {
  id: string;
  title: string;
  date: string;
  time: string;
  endTime: null;
  venue: string;
  address: string;
  area: "kbh";
  priceDKK: null;
  free: null;
  priceText: null;
  soldOut: null;
  cancelled: false;
  url: string;
  ticketUrl: string | null;
  description: null;
};

export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

/** `12:00` or `9.30` as HH:MM; null for anything else. */
export function timeOf(text: string | null | undefined): string | null {
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(text?.trim() ?? "");
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? `${m[1]!.padStart(2, "0")}:${m[2]}` : null;
}

/** ebillet.dk's number of the showing in a ticket link; null without one. */
const showingOf = (link: string | null): string | null => /\/billetter\/\d+\/(\d+)/.exec(link ?? "")?.[1] ?? null;

function rowOf(film: { title: string; url: string }, date: string, time: string, link: string | null): Row {
  const ticketUrl = /^https:\/\//.test(link ?? "") ? link : null;
  return {
    id: showingOf(ticketUrl) ?? `${film.url.replace(/\/+$/, "").split("/").pop()}-${date}-${time}`,
    title: film.title.replace(/\s+/g, " ").trim(),
    date,
    time,
    endTime: null,
    venue: VENUE,
    address: ADDRESS,
    area: "kbh",
    priceDKK: null,
    free: null,
    priceText: null,
    soldOut: null,
    cancelled: false,
    url: film.url,
    ticketUrl,
    description: null,
  };
}

export type Film = { title: string | null; url: string | null; days: { label: string | null; showings: { time: string | null; link: string | null }[] }[] };

const WEEKDAYS = ["søn", "man", "tirs", "ons", "tors", "fre", "lør"];

/**
 * `Søn 27/12` as a date: the programme gives no year, so it is the one, from last year to next, in which that day is
 * that weekday and nearest today. Null for anything else.
 */
export function dateOf(label: string | null | undefined, today: string): string | null {
  const m = /^(\p{L}+)\.?\s+(\d{1,2})\/(\d{1,2})$/u.exec(label?.trim() ?? "");
  const weekday = m ? WEEKDAYS.indexOf(m[1]!.toLowerCase()) : -1;
  if (!m || weekday < 0) return null;
  const year = Number(today.slice(0, 4));
  const found = [year - 1, year, year + 1]
    .map((y) => `${y}-${m[3]!.padStart(2, "0")}-${m[2]!.padStart(2, "0")}`)
    .filter((d) => isRealDate(d) && new Date(`${d}T12:00:00Z`).getUTCDay() === weekday);
  const away = (d: string) => Math.abs(Date.parse(d) - Date.parse(today));
  return found.sort((a, b) => away(a) - away(b))[0] ?? null;
}

/** Every showing of the programme as a row; `unreadable` counts those with no date, time, title or film page. */
export function rowsOf(films: readonly Film[], today: string): { rows: Row[]; unreadable: number } {
  const rows: Row[] = [];
  let unreadable = 0;
  for (const film of films) {
    for (const day of film.days) {
      const date = dateOf(day.label, today);
      for (const s of day.showings) {
        const time = timeOf(s.time);
        if (!date || !time || !film.title?.trim() || !film.url) unreadable++;
        else rows.push(rowOf({ title: film.title, url: film.url }, date, time, s.link));
      }
    }
  }
  return { rows, unreadable };
}
