// Pure helpers for Park Bio's programme of a day: every showing of it, which ones anyone may see, and the days that have any.
import { CINEMAS, toRows, today, type Row, type Text } from "./events";

export const ORIGIN = CINEMAS.kbh.origin;
/** The pause between two days' pages. */
export const timing = { pauseMs: 1000 };

export type Programme = {
  /** The day the page is of. */
  day: string;
  /** Every day with a showing, months ahead. */
  days: string[];
  /** The page's filters: 12 is "Børnefilm". A button has its number in its class, 0 when it has none. */
  groups: { id: Text; name: Text }[];
  films: { title: Text; page: Text; showings: { ticket: Text; label: Text; clock: Text; text: Text; classes: Text; closed: Text }[] }[];
};

/** A school's own showing. */
const SCHOOL = /skolevisning|skoleforestilling|med skolen i biografen/iu;
/** For members or guests alone, by the cinema's own words. */
const CLOSED = /(?:kun|forbeholdt) (?:for )?medlemmer|lukket (?:visning|forestilling|arrangement)/iu;
/** A film club's showing is for its members, unless its text says that anyone may come: "alle kan købe billet til filmen". */
const CLUB = /filmklub/iu;
const OPEN = /alle kan købe|åben(?:t)? for alle|alle er velkomne/iu;

const isPublic = (r: Row): boolean => {
  const [name, text] = [`${r.group}\n${r.title}\n${r.category}`, r.description ?? ""];
  return !SCHOOL.test(name) && !CLOSED.test(`${name}\n${text}`) && (!CLUB.test(name) || OPEN.test(text));
};

/** The day's showings anyone may buy a ticket to, and how many films could not be read. */
export function showingsOf(p: Programme): { rows: Row[]; unreadable: number } {
  // the page of a day with no showing has the films that come later, each with its first date
  if (!p.days.includes(p.day)) return { rows: [], unreadable: 0 };
  if (p.films.length === 0) return { rows: [], unreadable: 1 };
  const groups = new Map(p.groups.map((g) => [g.id, g.name]));
  const begun = p.day <= today();
  const rows: Row[] = [];
  let unreadable = 0;
  for (const film of p.films) {
    // "notforsale" is a showing that has begun, or one that is not sold to the public (a school's). Today's with a word of its own loses its button once it has begun.
    const showings = film.showings
      .filter((s) => !s.closed && !(begun && s.ticket === null && s.clock === null))
      .map((s) => ({ ...s, group: groups.get(/category_id_(\d+)/.exec(s.classes ?? "")?.[1] ?? null) ?? null }));
    if (film.showings.length > 0 && showings.length === 0) continue;
    const found = toRows({ ...film, showings }, "kbh", p.day);
    if (!found) unreadable++;
    else rows.push(...found.filter(isPublic));
  }
  return { rows, unreadable };
}
