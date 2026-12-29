// Pure helpers that turn Vester Vov Vov's programme into the command's rows, one per showing.

/** Vester Vov Vov's number in ebillet, which the app asks its programme by. */
export const ORGANIZER = "214";
export const VENUE = "Vester Vov Vov";
export const ADDRESS = "Absalonsgade 5, 1658 København V";
const FILM_PAGE = "https://vestervovvov.dk/filmdetaljer?movieId=";

type Text = string | null | undefined;
export type Movie = { id: number; name: string; names?: { da?: Text } | null; descriptions?: { da?: Text } | null };
export type Showtime = { id: number; movieId: number; dateTime: string; type?: { name?: Text } | null; freeSeats?: number | null; minPrice?: Text; maxPrice?: Text };
export type Programme = { movies: Movie[]; showtimes: Showtime[] };

export type Row = {
  id: string;
  title: string;
  date: string;
  time: string;
  endTime: null;
  venue: string;
  address: string;
  area: "kbh";
  priceDKK: number | null;
  priceMinDKK: number | null;
  priceMaxDKK: number | null;
  free: boolean | null;
  priceText: string | null;
  soldOut: true | null;
  cancelled: false;
  url: string;
  ticketUrl: null;
  description: string | null;
};

export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const oneLine = (s: Text) => (s ?? "").replace(/\s+/g, " ").trim() || null;

const CLOCK = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Copenhagen", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** An ISO time with its offset, as date and clock time in Copenhagen; null for anything else. */
export function copenhagen(iso: Text): { date: string; time: string } | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:?\d{2})$/.test(iso)) return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  const [date, time] = CLOCK.format(at).split(" ") as [string, string];
  return { date, time };
}

/** An amount in kroner as the app writes it ("100"); null for anything else. */
const kroner = (s: Text): number | null => (/^\d+(?:[.,]\d+)?$/.test((s ?? "").trim()) ? Number(s!.trim().replace(",", ".")) : null);

export function priceOf(s: Pick<Showtime, "minPrice" | "maxPrice">): Pick<Row, "priceDKK" | "priceMinDKK" | "priceMaxDKK" | "free" | "priceText"> {
  const min = kroner(s.minPrice);
  const max = kroner(s.maxPrice) ?? min;
  if (min === null || max === null || min <= 0) return { priceDKK: null, priceMinDKK: null, priceMaxDKK: null, free: null, priceText: null };
  if (min === max) return { priceDKK: min, priceMinDKK: null, priceMaxDKK: null, free: false, priceText: `${min} kr.` };
  return { priceDKK: null, priceMinDKK: Math.min(min, max), priceMaxDKK: Math.max(min, max), free: false, priceText: `${Math.min(min, max)}-${Math.max(min, max)} kr.` };
}

/** One showing as a row; null for one with no start or whose film the programme does not name. */
export function rowOf(s: Showtime, movies: ReadonlyMap<number, Movie>): Row | null {
  const movie = movies.get(s.movieId);
  const start = copenhagen(s.dateTime);
  const title = oneLine(movie?.names?.da) ?? oneLine(movie?.name);
  if (!movie || !start || !title) return null;
  const english = /engelske undertekster|english subtitles/i.test(s.type?.name ?? "");
  const text = oneLine(movie.descriptions?.da);
  return {
    id: String(s.id),
    title,
    date: start.date,
    time: start.time,
    endTime: null,
    venue: VENUE,
    address: ADDRESS,
    area: "kbh",
    ...priceOf(s),
    soldOut: s.freeSeats === 0 ? true : null,
    cancelled: false,
    url: `${FILM_PAGE}${movie.id}`,
    ticketUrl: null,
    description: english ? `English subtitles.${text ? ` ${text}` : ""}` : text,
  };
}

/** The programme's rows, and for each showing that could not be read its day, or null when its start cannot be read either. */
export function rowsOf(p: Programme): { rows: Row[]; unreadable: (string | null)[] } {
  const movies = new Map(p.movies.map((m) => [m.id, m]));
  const rows: Row[] = [];
  const unreadable: (string | null)[] = [];
  for (const s of p.showtimes) {
    const row = rowOf(s, movies);
    if (row) rows.push(row);
    else unreadable.push(copenhagen(s.dateTime)?.date ?? null);
  }
  return { rows, unreadable };
}

export const anyReadable = (p: Programme): boolean => rowsOf(p).rows.length > 0;
