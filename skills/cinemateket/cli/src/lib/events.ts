// Pure helpers that turn Cinemateket's programme into the command's rows, one per showing.

export const VENUE = "Cinemateket";
export const ADDRESS = "Gothersgade 55, 1123 København K";
const EVENT_PAGE = "https://www.dfi.dk/cinemateket/biograf/events/event/";

type Text = string | null | undefined;
export type Showtime = { date: string; duration?: number | null; ticketUrl?: Text; eventId: number; filmIds?: number[] | null; seriesIds?: number[] | null };
export type Program = {
  showtimes: Record<string, Showtime>;
  events: Record<string, { title?: Text; subtitle?: Text; description?: Text; aliasId?: Text }>;
  films: Record<string, { title?: Text; description?: Text }>;
  series: Record<string, { title?: Text }>;
};

export type Row = {
  id: string;
  title: string;
  date: string;
  time: string;
  endTime: string | null;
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
  series: string[];
  /** Whether it shows a film: a listening evening or a talk has none. */
  film: boolean;
  description: string | null;
};

export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const oneLine = (s: Text) => (s ?? "").replace(/\s+/g, " ").trim() || null;

/** `2027-01-02T11:15:00`, a time on Copenhagen's clock, as its date and HH:MM; null for anything else. */
export function startOf(s: Text): { date: string; time: string } | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(s ?? "");
  return m && isRealDate(m[1]!) && Number(m[2]) < 24 && Number(m[3]) < 60 ? { date: m[1]!, time: `${m[2]}:${m[3]}` } : null;
}

/** The clock time `minutes` after `time`, past midnight too; null without a length. */
export function endOf(time: string, minutes: number | null | undefined): string | null {
  if (!minutes || minutes <= 0 || minutes > 24 * 60) return null;
  const at = (Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) + minutes) % (24 * 60);
  return `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`;
}

/** A showing as a row; null for one with no start, no title or no page of its event. */
export function rowOf(id: string, s: Showtime, p: Program): Row | null {
  const start = startOf(s.date);
  const event = p.events[String(s.eventId)];
  const film = s.filmIds?.length ? p.films[String(s.filmIds[0])] : undefined;
  const title = oneLine(event?.title) ?? oneLine(film?.title);
  const alias = event?.aliasId?.trim();
  if (!start || !title || !alias || !/^[\w-]+$/.test(alias)) return null;
  const text = [oneLine(event?.subtitle), oneLine(event?.description) ?? oneLine(film?.description)].filter(Boolean).join(". ");
  return {
    id,
    title,
    date: start.date,
    time: start.time,
    endTime: endOf(start.time, s.duration),
    venue: VENUE,
    address: ADDRESS,
    area: "kbh",
    priceDKK: null,
    free: null,
    priceText: null,
    soldOut: null,
    cancelled: false,
    url: `${EVENT_PAGE}${alias}`,
    ticketUrl: /^https:\/\//.test(s.ticketUrl ?? "") ? s.ticketUrl! : null,
    series: (s.seriesIds ?? []).map((x) => oneLine(p.series[String(x)]?.title)).filter((t): t is string => t !== null),
    film: (s.filmIds?.length ?? 0) > 0,
    description: text || null,
  };
}

/** The programme's rows, and for each showing that could not be read its day, or null when its start cannot be read either. */
export function rowsOf(p: Program): { rows: Row[]; unreadable: (string | null)[] } {
  const rows: Row[] = [];
  const unreadable: (string | null)[] = [];
  for (const [id, s] of Object.entries(p.showtimes)) {
    const row = rowOf(id, s, p);
    if (row) rows.push(row);
    else unreadable.push(startOf(s.date)?.date ?? null);
  }
  return { rows, unreadable };
}

export const anyReadable = (p: Program): boolean => rowsOf(p).rows.length > 0;
