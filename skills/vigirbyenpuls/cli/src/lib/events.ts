// Pure helpers: which of the site's pages are of events, and a page as the command's rows.
import { hasOtherDate, isCalledOff, isHeld, nameOf, plain, plusDays, weekdayOf, whenOf, type Showing } from "./when";

export const ORIGIN = "https://vigirbyenpuls.dk";
/** The pause before each page. Tests change it. */
export const timing = { pauseMs: 1000 };

/** A page of an event, by the four parts of its path. */
export type Address = { kind: string; place: string; section: string; page: string };
/** A hall's page of opening hours. */
export type Hours = { kind: string; place: string; page: string };
export type Page = { title: string; lead: string | null; crumbs: string[]; lines: string[]; labels: string[]; tickets: string | null };

/**
 * A hall's events have a part of its pages to themselves: "arrangementer-i-badeanstalten-spanien",
 * "saunagus-paa-aarhus-svoemmestadion", "events-paa-skoejtebanen", "boernefoedselsdag-og-pool-party".
 */
const SECTION = /(?:^|-)(?:arrangementer|events?|[a-z]*gus|party)(?:-|$)/;
/** To hold a birthday there, or to hire the hall, is no event. */
const HIRE = /^(?:hold|lej|book)-/;

/** The pages the sitemap has that are of events. */
export const eventPages = (paths: string[]): Address[] =>
  paths.flatMap((path) => {
    const [kind, place, section, page, more] = path.split("/").slice(1);
    return kind && place && section && page && more === undefined && SECTION.test(section) && !HIRE.test(page) ? [{ kind, place, section, page }] : [];
  });
/** The page of opening hours of an event's hall; null when it has none. */
export function hoursOf(paths: string[], a: Address): Hours | null {
  const page = paths.map((p) => p.split("/").slice(1)).find((p) => p.length === 3 && p[0] === a.kind && p[1] === a.place && p[2]!.endsWith("aabningstider"))?.[2];
  return page ? { kind: a.kind, place: a.place, page } : null;
}

/** The halls' addresses, as each one's own page gives it. The outdoor rink has none: it is in the park by Musikhuset. */
const ADDRESSES: Record<string, string> = {
  "badeanstalten-spanien": "Spanien 1, 8000 Aarhus C",
  "aarhus-svoemmestadion": "F. Vestergaards Gade 5, 8000 Aarhus C",
  "lyseng-svoemmebad": "Lysengvej 4, 8270 Højbjerg",
  gellerupbadet: "Karen Blixens Boulevard 41A, 8220 Brabrand",
};

export type Row = {
  id: string;
  title: string;
  date: string;
  time: string | null;
  endTime: string | null;
  venue: string;
  address: string | null;
  area: "aarhus";
  priceDKK: number | null;
  free: false | null;
  priceText: string | null;
  ageFrom: number | null;
  soldOut: true | null;
  cancelled: boolean;
  url: string;
  ticketUrl: string | null;
  description: string | null;
};

const DATED = /^Sidst opdateret:\s*(\d{1,2})\. (\p{L}+) (\d{4})$/u;
/** The day the page says it was last changed; null when it does not. */
export function changedOf(labels: string[]): string | null {
  const m = labels.map((l) => DATED.exec(l.trim())).find(Boolean);
  // read as any date with a year
  return m ? (whenOf([`${m[1]}. ${m[2]} ${m[3]}`], "2000-01-01").showings[0]?.date ?? null) : null;
}

/** "250 kr. pr. person"; for a price that comes on top of the entrance, the words alone, since the sum is not there. */
export function priceOf(lines: string[]): { priceDKK: number | null; free: false | null; priceText: string | null } {
  for (const line of lines) {
    const m = /(\d{1,4}) kr\.?(?:,?\s*pr\s*\.\s*(\p{L}+))?/u.exec(line);
    if (!m) continue;
    const entrance = /^[^.]*\+ almindelig entré/iu.test(line.slice(m.index + m[0].length));
    return { priceDKK: entrance ? null : Number(m[1]), free: false, priceText: `${m[1]} kr.${m[2] ? ` pr. ${m[2]}` : ""}${entrance ? " + almindelig entré" : ""}` };
  }
  return { priceDKK: null, free: null, priceText: null };
}

/** The age a page says an event is from: "for personer 15+", "hvor alle over 15 år kan deltage". */
export function ageOf(lines: string[]): number | null {
  const m = lines.map((l) => /(?:for (?:personer|alle)(?: fra| over)?|alle over) (\d{1,2})\s*(?:\+|år)/iu.exec(l)).find(Boolean);
  return m ? Number(m[1]) : null;
}

/** "Tirsdagsgus - afslut dagen med varme" is its name and a line about it; "Tirsdags- og torsdagsgus" is on a Tuesday the "Tirsdagsgus". */
function titleOf(title: string, date: string, label: string | null): string {
  const name = title.split(" - ")[0]!;
  const days = /^\p{L}+- og \p{L}+?dags(\p{L}+)$/iu.exec(name);
  if (days) {
    const day = nameOf(weekdayOf(date));
    return `${day[0]!.toUpperCase()}${day.slice(1)}s${days[1]}`;
  }
  // a day's two parties: "Pool Party for børn 1.-6. klasse" is one "For 1.-3. klasse", then one "For 4.-6. klasse"
  return label && /^for /i.test(label) && / for /i.test(name) ? `${name.split(/ for /i)[0]} ${label[0]!.toLowerCase()}${label.slice(1)}` : name;
}

/**
 * A page as rows from `from` to `to`, whether it says when it is on at all (`dated`), and whether it does so, or says when
 * it is not, in a way that is not read here (`unread`). `special` is the days its hall keeps other hours.
 */
export function rowsOf(a: Address, page: Page, special: Map<string, string | null>, today: string, from: string, to: string): { rows: Row[]; dated: boolean; unread: boolean } {
  const lead = page.lead === null ? null : plain(page.lead);
  const lines = page.lines.map(plain).filter(Boolean);
  const text = lead ? [lead, ...lines] : lines;
  const { showings, weekly, season, off, unread } = whenOf(text, changedOf(page.labels) ?? today);
  const held: Showing[] = [];
  if (weekly.length) {
    for (let date = from; date <= to; date = plusDays(date, 1)) {
      for (const rule of weekly) {
        if (rule.weekday !== weekdayOf(date) || (season.from && date < season.from) || (season.to && date > season.to)) continue;
        for (const span of rule.spans.length ? rule.spans : [null]) if (isHeld(date, span, special)) held.push({ date, span, label: null });
      }
    }
  }
  // "Næste gang er tirsdag den 5. januar" is one of the weekly rule's own
  const own = (s: Showing) => held.some((h) => h.date === s.date && (s.span === null || h.span?.start === s.span.start));
  const on = [...showings.filter((s) => s.date >= from && s.date <= to && !own(s)), ...held];
  const title = plain(page.title);
  const about = lines.filter((l) => !/^køb billet/i.test(l));
  const calledOff = isCalledOff([title, ...text], weekly.length > 0);
  const rows = on.map(({ date, span, label }) => ({
    id: `${a.place}-${a.page}-${date}${span ? `-${span.start.replace(":", "")}` : ""}`,
    title: titleOf(title, date, label),
    date,
    time: span?.start ?? null,
    endTime: span?.end ?? null,
    venue: plain(page.crumbs[2] ?? a.place),
    address: ADDRESSES[a.place] ?? null,
    area: "aarhus" as const,
    ...priceOf(text),
    ageFrom: ageOf(text),
    // said of the page, so of its one showing
    soldOut: (showings.length === 1 && [title, ...text].some((t) => /(?<!\p{L})udsolgt(?!\p{L})/iu.test(t)) ? true : null) as true | null,
    cancelled: calledOff || off.includes(date),
    url: `${ORIGIN}/${a.kind}/${a.place}/${a.section}/${a.page}`,
    // the halls paste links out of Facebook
    ticketUrl: page.tickets?.replace(/&fbclid=[^&]*/, "") ?? null,
    description: [label, lead, ...about].filter(Boolean).join("\n") || null,
  }));
  const dated = showings.length > 0 || weekly.length > 0;
  return { rows, dated, unread: unread || (!dated && hasOtherDate(text)) };
}
