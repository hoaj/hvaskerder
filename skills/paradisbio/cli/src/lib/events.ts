// Pure helpers that turn a film on Øst for Paradis's events page into the command's rows.

export const ORIGIN = "https://www.paradisbio.dk";

type Text = string | null;
/** A button with a start: `label` is its whole word (`Slow Sunday`), which `clock` cuts short (`Slow Su... 15:00`). */
export type Showing = { ticket: Text; label: Text; clock: Text; text: Text };
/** One film on one day. */
export type Film = { title: Text; page: Text; showings: Showing[] };

export type Row = {
  id: string;
  title: string;
  category: string | null;
  special: boolean;
  date: string;
  time: string;
  endTime: null;
  venue: "Øst for Paradis";
  address: "Paradisgade 9C, 8000 Aarhus C";
  area: "aarhus";
  priceDKK: 0 | null;
  free: true | null;
  priceText: "Gratis" | null;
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

// A status before or after a text, or all there is of it: "UDSOLGT: Fjord", "Fjord (AFLYST)", "Udsolgt".
const WORD = String.raw`(udsolgt|aflyst|udskudt)(?!\p{L})`;
const LEADING = new RegExp(String.raw`^[(\[]?\s*${WORD}\s*(?:[)\]]\s*[-–—:!.|]*|[-–—:!.|]+|$)\s*`, "iu");
const TRAILING = new RegExp(String.raw`(?:\s*[-–—:|]\s*|\s*[(\[]\s*)${WORD}\s*[)\]!.]*\s*$`, "iu");

/** The text without its status words, and the status they gave. */
export function statusOf(raw: Text): { text: string; soldOut: true | null; cancelled: boolean } {
  let text = (raw ?? "").trim();
  let soldOut: true | null = null;
  let cancelled = false;
  for (;;) {
    const m = LEADING.exec(text) ?? TRAILING.exec(text);
    if (!m) break;
    if (/^udsolgt/i.test(m[1]!)) soldOut = true;
    else cancelled = true;
    text = (text.slice(0, m.index) + text.slice(m.index + m[0].length)).trim();
  }
  return { text, soldOut, cancelled };
}

/** The day, from the link to the film's page: "/movie_details/16227_date=2027-01-04/cat=5#synopsis". The page's headings give no year. */
export function dateOf(film: Film): string | null {
  const date = /_date=(\d{4}-\d{2}-\d{2})(?!\d)/.exec(film.page ?? "")?.[1];
  return date && isRealDate(date) ? date : null;
}

/** What is on is no film: albums played in the dark, a lecture, an author's talk. */
const NO_FILM = /pitchblack playback|tænkepauser|foredrag|forfattertalk/iu;
/** What an evening has beside the film, by the cinema's own words: someone who talks about it, something to eat or drink, a gift. */
const EXTRA =
  /(?:oplæg|snak|samtale|foredrag|formidling|besøg|bogrelease|talks?(?!\p{L}))|(?<!\p{L})(?:intro|indled|debat|panel|gæst|quiz|koncert|glas|drink|kaffe|brunch|snack|server|gratis|inkluder|byder på|med i bill?et|gennem aftenen|(?:efter|inden|før) filmen|(?:mød|vin|øl|q ?& ?a)(?!\p{L}))/iu;

const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** A film's showings that day as rows; null when it, or one of them, has no readable title, date, number or start. */
export function toRows(film: Film): Row[] | null {
  const date = dateOf(film);
  const named = statusOf(film.title);
  // the cinema's mark on a film from Cinemateket: "Seven - CIN"
  const title = named.text.replace(/\s+-\s+CIN$/, "");
  if (!title || !date || film.showings.length === 0) return null;
  const rows: Row[] = [];
  for (const s of film.showings) {
    // the showing's number, last in the link to its tickets
    const id = /^\/\w+\/(\d+)$/.exec(s.ticket ?? "")?.[1];
    const clock = /(?<!\d)([01]?\d|2[0-3])[:.]([0-5]\d)$/.exec(s.clock ?? "");
    if (!id || !clock) return null;
    const [label, text] = [statusOf(s.label), statusOf(s.text)];
    // "Event" says nothing, and some labels are the title again
    const word = /^(?:event)?$/i.test(label.text) || letters(label.text) === letters(title) ? null : label.text;
    const free = /^gratis(?!\p{L})/iu.test(title) || /^gratis(?!\p{L})/iu.test(label.text);
    rows.push({
      id,
      title,
      category: word ?? (title === named.text ? null : "Cinemateket"),
      special: free || NO_FILM.test(title) || EXTRA.test(`${label.text}\n${text.text}`),
      date,
      time: `${clock[1]!.padStart(2, "0")}:${clock[2]}`,
      endTime: null,
      venue: "Øst for Paradis",
      address: "Paradisgade 9C, 8000 Aarhus C",
      area: "aarhus",
      // the page names no other price: it is in the ticket shop
      priceDKK: free ? 0 : null,
      free: free || null,
      priceText: free ? "Gratis" : null,
      soldOut: named.soldOut ?? label.soldOut ?? text.soldOut,
      cancelled: named.cancelled || label.cancelled || text.cancelled,
      url: new URL(film.page!.replace(/#.*$/, ""), ORIGIN).href,
      ticketUrl: ORIGIN + s.ticket,
      description: text.text || null,
    });
  }
  return rows;
}

export type Selection = { today: string; from: string; to: string; includeCancelled: boolean; limit: number };

export function selectEvents(films: readonly Film[], sel: Selection) {
  const rows: Row[] = [];
  let unreadable = 0;
  for (const film of films) {
    // a film dated outside the period says nothing about it
    const date = dateOf(film);
    if (date && (date < sel.from || date > sel.to)) continue;
    const found = toRows(film);
    if (!found) unreadable++;
    else rows.push(...found.filter((r) => !r.cancelled || sel.includeCancelled));
  }
  rows.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  return {
    source: "Øst for Paradis (paradisbio.dk)",
    total: rows.length,
    // The page is of upcoming events, and may drop today's once it has begun. With no film at all, an empty page and
    // one that could not be filled look the same.
    complete: sel.from > sel.today && unreadable === 0 && rows.length <= sel.limit && films.length > 0,
    unreadable,
    events: rows.slice(0, sel.limit),
  };
}
