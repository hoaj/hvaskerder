// Pure helpers that turn the programme on Grand Teatret's front page into the command's rows, one per showing.

export const VENUE = "Grand Teatret";
export const ADDRESS = "Mikkel Bryggers Gade 8, 1460 København K";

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

export type Film = {
  title: string | null;
  url: string | null;
  showings: { day: string | null; time: string | null; friendsOnly: string | null; buy: string | null; reserve: string | null }[];
};

/** `12-27-2026`, month first, as 2026-12-27; null for anything else. */
export function dateOf(day: string | null | undefined): string | null {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(day?.trim() ?? "");
  const iso = m ? `${m[3]}-${m[1]}-${m[2]}` : "";
  return isRealDate(iso) ? iso : null;
}

/** Every showing as a row, without those for the cinema's friends only; `unreadable` counts those with no date, time, title or film page. */
export function rowsOf(films: readonly Film[]): { rows: Row[]; unreadable: number } {
  const rows: Row[] = [];
  let unreadable = 0;
  for (const film of films) {
    for (const s of film.showings) {
      if (s.friendsOnly?.trim()) continue;
      const date = dateOf(s.day);
      const time = timeOf(s.time);
      if (!date || !time || !film.title?.trim() || !film.url) unreadable++;
      else rows.push(rowOf({ title: film.title, url: film.url }, date, time, s.buy || s.reserve));
    }
  }
  return { rows, unreadable };
}
