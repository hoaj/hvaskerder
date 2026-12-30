/** Showings of one event, from several sources: grouped around a lead, which every one of them must match. */
import { SOURCES, type Source } from "../collect/types";
import { addressQuery } from "../places/query";
import { byStart, type Point, type Row, type Showing } from "./showings";
import { COMMON, containsWords, memo, norm, plainTitle } from "./text";

/** Starting values from hoaj/hvaskerder#70, measured in #86. */
export const LIMITS = { startMinutes: 30, pointMetres: 300, wordShare: 0.5 };
export type Limits = typeof LIMITS;
export interface GroupOptions {
  limits?: Limits;
  /** The sources in the order of who leads. */
  lead?: readonly Source[];
}

/** The lead first. */
export type Group = Showing[];

/** A dinner for all, which a post in English and the house's own list in Danish name differently (#564). "dinner" stays: two English titles share two words. */
const DINNER = /(?<!\p{L})(?:communal|community) dinner(?!\p{L})/gu;
const oneLanguage = (title: string): string => title.replace(DINNER, "fællesspisning dinner");
/** What a title is compared by. */
const titleKey = memo((title: string) => oneLanguage(norm(plainTitle(title))));
/** A code of two or three letters in brackets, such as a country's after a name: "Roya (dk)", "Kontravoid (US/CA)". */
const CODE = /\(\s*\p{L}{2,3}(?:\s*[/,&+]\s*\p{L}{2,3})*\s*\)/gu;
const codes = memo((title: string) => (plainTitle(title).match(CODE) ?? []).map(norm).sort().join());
const bareKey = memo((title: string) => oneLanguage(norm(plainTitle(title).replace(CODE, " "))));
/** Without their codes, unless both have codes and not the same: "Omvisning (EN)" is not "Omvisning (DA)". */
const keys = (a: string, b: string): [string, string] =>
  codes(a) && codes(b) && codes(a) !== codes(b) ? [titleKey(a), titleKey(b)] : [bareKey(a), bareKey(b)];

const FILLER = new Set("a af and at børn de den der det en er et familier for fra i med of og on på the til ved with år".split(" "));
const DA_DAYS = "mandag tirsdag onsdag torsdag fredag lørdag søndag".split(" ");
const EN_DAYS = "monday tuesday wednesday thursday friday saturday sunday".split(" ");
const WEEKDAY = new RegExp(`^(${[...DA_DAYS, ...EN_DAYS].join("|")})(?:s(\\p{L}*))?$`, "u");
/** A weekday in Danish or English is one word, and apart from what is written on to it: "Onsdagsløb" is "Wednesday" and "løb" (#587). */
const dayApart = (word: string): string[] => {
  const [, day, rest] = WEEKDAY.exec(word) ?? [];
  if (!day) return [word];
  const da = DA_DAYS[EN_DAYS.indexOf(day)] ?? day;
  return rest ? [da, rest] : [da];
};
const words = (title: string, apart: boolean): string[] => title.split(" ").flatMap((w) => (apart ? dayApart(w) : [w])).filter((w) => !FILLER.has(w) && !/^\d+$/.test(w));
/** One title names a weekday in English and the other in Danish. */
const twoLanguages = (a: string, b: string): boolean => [[a, b], [b, a]].some(([x, y]) => x!.split(" ").some((w) => EN_DAYS.includes(WEEKDAY.exec(w)?.[1] ?? "")) && y!.split(" ").some((w) => DA_DAYS.includes(WEEKDAY.exec(w)?.[1] ?? "")));
const numbers = (title: string): string => [...new Set(title.match(/\d+/g) ?? [])].sort().join();
/** 3 the same, 2 one contains the other, 1 most words shared, 0 another event. */
type Likeness = 0 | 1 | 2 | 3;

/** The same, or one contains the other, or they share most words (of the shorter, and at least two). "(1-6 år)" is not "(7-12 år)". */
export function likeness(a: string, b: string, limits: Limits = LIMITS): Likeness {
  const [x, y] = keys(a, b);
  if (!x || !y) return 0;
  // "Julefreds Koncert" is "Julefredskoncert" (#187)
  if (x === y || squash(x) === squash(y)) return 3;
  const [s, l] = x.length <= y.length ? [x, y] : [y, x];
  if (s.length >= 5 && containsWords(l, s)) return 2;
  if (numbers(s) && numbers(l) && numbers(s) !== numbers(l)) return 0;
  const apart = twoLanguages(s, l);
  const [f, m] = [new Set(words(s, apart)), new Set(words(l, apart))];
  const shared = [...f].filter((w) => m.has(w)).length;
  return shared >= 2 && shared > Math.min(f.size, m.size) * limits.wordShare ? 1 : 0;
}

/** Houses of several houses: when the text names more, it is the more that says which. */
const INSTITUTIONS = new Set(["det kongelige teater", "tivoli", "nordisk film biografer", "københavns universitet"]);
/** The house first, then what else the text names: its room, its institution or its street. */
const names = memo((venue: string): string[] => {
  const parts = venue
    .split(/,|\||\s[-–]\s/)
    .map((p) => norm(p).replace(/é/g, "e").replace(/(?:^| )(?:\d+ sal|stuen)$/, "").replace(/^\d{4} (?=københavn)/, ""))
    .filter((p) => p.length >= 3 && !COMMON.has(p))
    .map((p) => {
      const bare = p.replace(/^(?:kulturhuset|spillestedet|teatret|teater) /, "");
      return bare.length >= 3 && !COMMON.has(bare) ? bare : p;
    });
  const houses = parts.filter((p) => !INSTITUTIONS.has(p));
  return houses.length ? houses : parts;
});
const squash = (s: string): string => s.replace(/ /g, "");
/** The two houses' names are the same or one contains the other, or one's house is named in the other's text. */
function sameVenue(a: string | null, b: string | null): boolean {
  const [x, y] = [names(a ?? ""), names(b ?? "")];
  if (!x.length || !y.length) return norm(a) !== "" && norm(a) === norm(b);
  const [p, q] = [x[0]!, y[0]!];
  const named = (part: string, house: string) => squash(part) === squash(house) || (part.includes(" ") && containsWords(house, part));
  return containsWords(p, q) || containsWords(q, p) || x.some((n) => named(n, q)) || y.some((n) => named(n, p));
}

export function metres(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6_371_000;
}

type Placed = Pick<Row, "title" | "venue" | "point" | "address" | "page" | "source" | "extra">;

/** A label before the place, such as "Meet:" or "Meeting point:". */
const LABEL = /^\s*(?:\p{L}+\s+){0,2}\p{L}+\s*:/u;
/** What follows each 📍 in a text. */
const pinned = memo((text: string) => text.split("📍").slice(1).map((t) => norm(t.split("\n")[0]!.replace(LABEL, ""))).join("\n"));
/**
 * A row's text says with a 📍 that it is at the other's venue: Facebook gives an event without a place its page's name,
 * which may be a house elsewhere (#587). Not for two that are at one place already, nor for a venue of one word, which
 * may begin another's name.
 */
export function namesVenue(a: Pick<Row, "extra" | "page" | "venue" | "point">, b: Pick<Row, "venue" | "point">): boolean {
  const house = names(b.venue ?? "")[0];
  if (!house?.includes(" ") || sameVenue(a.venue, b.venue) || (a.point && b.point && metres(a.point, b.point) <= LIMITS.pointMetres)) return false;
  return pinned(a.extra.description ?? a.page?.description ?? "").split("\n").some((p) => `${p} `.startsWith(`${house} `));
}
/** The same street and number, unless the points say that it is two houses. */
function sameHouse(a: Placed, b: Placed): boolean {
  const key = addressQuery(a)?.key;
  return key !== undefined && key === addressQuery(b)?.key && !(a.point && b.point && metres(a.point, b.point) > HOUSE_METRES);
}
/** Points of one address this far apart are of two houses: a garden as large as Tivoli is one. */
export const HOUSE_METRES = 1000;
const missing = (p: Placed): boolean => !p.venue && !p.point;
const together = (a: Placed, b: Placed, limits: Limits): boolean =>
  namesVenue(a, b) || namesVenue(b, a) || sameVenue(a.venue, b.venue) || sameHouse(a, b) || (!!a.point && !!b.point && metres(a.point, b.point) <= limits.pointMetres);
function alike(a: Placed, b: Placed, limits: Limits): Likeness {
  const like = likeness(a.title, b.title, limits);
  if (missing(a) || missing(b)) return like === 3 ? 3 : 0;
  return together(a, b, limits) ? like : 0;
}

/** Two words or more with a capital each: a person or a band, but also a house or a district (`sharedNames`). */
const NAME = /(?<![\p{L}\p{N}])\p{Lu}\p{Ll}[\p{L}'’-]*(?: \p{Lu}\p{Ll}[\p{L}'’-]*)+/gu;
const namesIn = memo((text: string) => [...new Set((text.match(NAME) ?? []).map(norm))]);
const namesOf = (r: Row): string[] => namesIn(`${r.title}\n${r.extra.description ?? r.page?.description ?? ""}`);
/** The names that both rows' titles or texts give, without the house's own and a town's or a district's. */
function sharedNames(a: Row, b: Row): number {
  const houses = [norm(a.venue), norm(b.venue)];
  const other = namesOf(b);
  return namesOf(a).filter((n) => other.includes(n) && !houses.some((h) => containsWords(h, n) || (h && containsWords(n, h))) && ![...COMMON].some((c) => containsWords(n, c))).length;
}

/** The lead's title at the group's place, which is the lead's unless it has none. */
const asPlaced = (g: Group): Placed => {
  const placed = g.find((s) => s.row.venue || s.row.point)?.row;
  return { title: g[0]!.row.title, venue: placed?.venue ?? null, point: placed?.point ?? null, address: placed?.address ?? null, page: placed?.page, source: (placed ?? g[0]!.row).source, extra: (placed ?? g[0]!.row).extra };
};
const minutes = (start: string): number => Date.parse(start + "Z") / 60_000;
/** Two starts close enough to be one showing's. */
export const nearStart = (a: string, b: string, limits: Limits = LIMITS): boolean => Math.abs(minutes(a) - minutes(b)) <= limits.startMinutes;
const startOf = (g: Group): string | null => g.find((s) => s.start)?.start ?? null;
const identical = (a: Showing, b: Showing): boolean =>
  a.start === b.start && (titleKey(a.row.title) || a.row.title) === (titleKey(b.row.title) || b.row.title) && norm(a.row.venue) === norm(b.row.venue) && norm(a.row.address) === norm(b.row.address);

/** A link as one page: a page below the site's front page, without what trackers add; null for a front page. */
const linkKey = memo((url: string): string | null => {
  if (!URL.canParse(url)) return null;
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol)) return null;
  for (const k of [...u.searchParams.keys()]) if (k === "fbclid" || k.startsWith("utm_")) u.searchParams.delete(k);
  const path = u.pathname.replace(/\/+$/, "");
  return path ? `${u.hostname.replace(/^www\./, "").toLowerCase()}${path}${u.search}` : null;
});
const ownLink = (r: Row): string | null => (r.url ? linkKey(r.url) : null);
const homeLink = (r: Row): string | null => (r.page?.home ? linkKey(r.page.home) : null);
/** Sources whose row is the only showing of its event, at its own page: a race's registration. A show's page is not. */
const ONE_SHOWING: readonly Source[] = ["raceresult"];
/**
 * The organiser's link of one (Facebook's ticket link) is the other's own page, the other's source gives one row per
 * event (`ONE_SHOWING`), and no other showing that day has that link: the organiser says they are one event, whatever
 * their starts (a host's wrong clock on Facebook: the CPH Urban New Year Half, 2026). A show's page, which several
 * showings link to though a source may list only one of them, ties none (the Royal Theatre's New Year concert at 11:00
 * and 19:00).
 */
function linked(a: Row, b: Row, single: (link: string) => boolean): boolean {
  const ties = (x: Row, y: Row) => {
    const home = homeLink(x);
    return ONE_SHOWING.includes(y.source) && !!home && home === ownLink(y) && single(home);
  };
  return ties(a, b) || ties(b, a);
}

/**
 * Source by source in lead order: each showing joins the matching group with the nearest start (of several, the one
 * with the likest title), or becomes a lead. A group takes one showing of a source, unless two are identical. Where one
 * has no start, the titles must be the same or one contain the other, and the day may hold no second start of it.
 * Titles that are not alike, as in two languages, are of one event when both rows name the same two people at the same
 * place and the very same start: nobody is at two things at once. Two whose organiser's link is the other's own page are
 * one event, at any start and place (`linked`): the lead's start is the event's.
 */
export function group(showings: Showing[], { limits = LIMITS, lead = SOURCES }: GroupOptions = {}): Group[] {
  const groups: Group[] = [];
  /** The only start that day for this title at this place, within the limit. */
  const oneStart = (p: Placed): boolean => {
    const at = showings.filter((s) => s.start && alike(p, s.row, { ...limits, wordShare: 1 })).map((s) => minutes(s.start!));
    return at.length > 0 && Math.max(...at) - Math.min(...at) <= limits.startMinutes;
  };
  /** How many showings have the link, as their own page or as the organiser's. */
  const uses = new Map<string, number>();
  for (const s of showings) for (const k of new Set([ownLink(s.row), homeLink(s.row)])) if (k) uses.set(k, (uses.get(k) ?? 0) + 1);
  const single = (link: string) => uses.get(link) === 2;
  for (const source of lead) {
    const unique: Showing[][] = [];
    const own = showings.filter((s) => s.row.source === source).sort((a, b) => byStart(a, b) || key(a).localeCompare(key(b)));
    for (const s of own) {
      const same = unique.find((u) => identical(u[0]!, s));
      if (same) same.push(s);
      else unique.push([s]);
    }
    const pairs: { u: Showing[]; g: Group; gap: number; like: Likeness; extra: number }[] = [];
    for (const u of unique) {
      for (const g of groups) {
        const [a, b] = [startOf(g), u[0]!.start];
        const samePeople = () => a !== null && a === b && together(asPlaced(g), u[0]!.row, limits) && sharedNames(g[0]!.row, u[0]!.row) >= 2;
        const extra = Math.abs(titleKey(g[0]!.row.title).length - titleKey(u[0]!.row.title).length);
        if (likeness(g[0]!.row.title, u[0]!.row.title, limits) && g.some((s) => linked(s.row, u[0]!.row, single))) {
          // before any pair of alike titles: the organiser has said which event it is
          pairs.push({ u, g, gap: -1, like: 1, extra });
          continue;
        }
        const like = alike(asPlaced(g), u[0]!.row, limits) || (samePeople() ? 1 : 0);
        if (!like) continue;
        if (a && b) {
          const gap = Math.abs(minutes(a) - minutes(b));
          if (gap <= limits.startMinutes) pairs.push({ u, g, gap, like, extra });
        } else if (like >= 2 && ((!a && !b) || oneStart(a ? u[0]!.row : asPlaced(g)))) pairs.push({ u, g, gap: Infinity, like, extra });
      }
    }
    pairs.sort((a, b) => (a.gap === b.gap ? 0 : a.gap - b.gap) || b.like - a.like || a.extra - b.extra);
    const placed = new Set<Showing[]>();
    const taken = new Set<Group>();
    for (const { u, g } of pairs) {
      if (placed.has(u) || taken.has(g)) continue;
      g.push(...u);
      placed.add(u);
      taken.add(g);
    }
    groups.push(...unique.filter((u) => !placed.has(u)));
  }
  return groups;
}

/** What a showing says, so that the order does not depend on how the rows came or on their ids. */
const key = (s: Showing): string => [s.row.title, s.row.venue, s.row.address, s.row.id].join("\n");
