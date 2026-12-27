// Reads when something is on out of the Danish text of a page: dates, weekly rules, and the days a hall keeps other hours.
// Pure. Nothing is guessed: a day without an hour gets no hour, and a text without a day gives nothing.

const MONTHS = ["januar", "februar", "marts", "april", "maj", "juni", "juli", "august", "september", "oktober", "november", "december"];
/** As JavaScript counts them. */
const WEEKDAYS = ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"];
const WEEKDAY = `(?:${WEEKDAYS.join("|")})`;
const HOUR = String.raw`\d{1,2}(?:[.:]\d{2})?`;
/** "17-20", "18.00-19.25", "18" */
const SPAN = String.raw`${HOUR}(?:\s*-\s*${HOUR})?(?![\d.:]*\d)`;
/** "kl. 18.00-19.25 og 19.30-21.00", "kl. 18, 19 og 20" */
const CLOCK = String.raw`kl(?:okken|\.)?\s*(?:${SPAN})(?:\s*(?:,|og)\s*(?:${SPAN}))*`;
/** "2.", "27. og 28.", "6. + 7.", "24.-26.", "24. til 26." and the month, with the weekday before it and the year after it when they are there */
const DATE = String.raw`(?:(?<weekday>${WEEKDAY})\s+)?(?:den\s+|d\.\s*)?(?<days>\d{1,2}\.(?:\s*(?:,|og|-|\+|til)\s*\d{1,2}\.)*)\s*(?<month>${MONTHS.join("|")})(?!\p{L})(?:\s+(?<year>\d{4}))?`;

/** A start and an end, "HH:MM". */
export type Span = { start: string; end: string | null };
/** One showing: `label` is what the page calls it when a day has several ("For 1.-3. klasse"). */
export type Showing = { date: string; span: Span | null; label: string | null };
/** Every week on `weekday` (0 is Sunday). No spans: the page names no hour. */
export type Weekly = { weekday: number; spans: Span[] };
/**
 * `season` is the first and last day of the weekly rules, when the page names them ("fra 1. oktober til 30. april"); `off` the days it
 * says that nothing is on; `unread` that it excepts days in words that are no dates ("i skolernes ferier").
 */
export type When = { showings: Showing[]; weekly: Weekly[]; season: Season; off: string[]; unread: boolean };
type Season = { from: string | null; to: string | null };

const DAY = 86_400_000;
export const plusDays = (date: string, n: number): string => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const weekdayOf = (date: string): number => new Date(`${date}T12:00:00Z`).getUTCDay();
export const nameOf = (weekday: number): string => WEEKDAYS[weekday]!;
export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** One kind of dash and of space. */
export const plain = (s: string): string => s.replace(/[‐‑‒–—−]/g, "-").replace(/\s+/g, " ").trim();
const all = (re: string, text: string) => [...text.matchAll(new RegExp(re, "giu"))];

const clock = (h: string): string | null => {
  const m = /^(\d{1,2})(?:[.:](\d{2}))?$/.exec(h.trim());
  return m && Number(m[1]) < 24 && Number(m[2] ?? 0) < 60 ? `${m[1]!.padStart(2, "0")}:${m[2] ?? "00"}` : null;
};
/** The spans of "18.00-19.25 og 19.30-21.00". */
export function spansOf(text: string): Span[] {
  return all(SPAN, text).flatMap(([m]) => {
    const [start, end] = m!.split("-").map(clock);
    return start ? [{ start, end: end ?? null }] : [];
  });
}

/**
 * The days a DATE names. Without a year it is the next such day from the page's last change, or one up to 60 days before
 * it (a page may be changed after its event); a weekday decides between the years.
 */
function datesOf(m: RegExpMatchArray, year: string | undefined, changed: string): string[] {
  const { weekday, days, month } = m.groups!;
  const mm = String(MONTHS.indexOf(month!.toLowerCase()) + 1).padStart(2, "0");
  const numbers = [...days!.matchAll(/(-|til)?\s*(\d{1,2})\./gi)].reduce<number[]>((ns, [, dash, n]) => {
    for (let k = dash && ns.length ? ns.at(-1)! + 1 : Number(n); k <= Number(n); k++) ns.push(k);
    return ns;
  }, []);
  const wanted = weekday ? WEEKDAYS.indexOf(weekday.toLowerCase()) : null;
  const on = (y: number, d: number) => `${y}-${mm}-${String(d).padStart(2, "0")}`;
  const own = Number(changed.slice(0, 4));
  const near = [own - 1, own, own + 1].filter((y) => isRealDate(on(y, numbers[0]!)));
  const right = near.filter((y) => wanted === null || weekdayOf(on(y, numbers[0]!)) === wanted);
  const coming = (ys: number[]) => ys.find((y) => on(y, numbers[0]!) >= plusDays(changed, -60));
  const y = year ? Number(year) : (coming(right) ?? (wanted === null ? undefined : right.at(-1)) ?? coming(near));
  return y === undefined ? [] : numbers.map((d) => on(y, d)).filter(isRealDate);
}

/** Every day from one date to another: "28. juni - 8. august", "24. december til og med 1. januar 2027". It is the one that ends next, so that a season under way is this one. */
function rangeOf(a: RegExpMatchArray, b: RegExpMatchArray, changed: string): string[] {
  const inYear = (date: string, n: number) => `${Number(date.slice(0, 4)) + n}${date.slice(4)}`;
  const own = a.groups!.year;
  let [to] = datesOf(b, b.groups!.year ?? own, changed);
  let [from] = datesOf(a, own ?? to?.slice(0, 4), changed);
  if (!from || !to) return [];
  // over New Year
  if (to < from && own && !b.groups!.year) to = inYear(to, 1);
  else if (to < from) from = inYear(from, -1);
  const days: string[] = [];
  if (isRealDate(from) && isRealDate(to)) for (let d = from; d <= to; d = plusDays(d, 1)) days.push(d);
  return days;
}
type Named = { at: number; end: number; dates: string[]; range: boolean };
/** The days a text names, in its order, each with where it stands. */
function daysIn(text: string, changed: string): Named[] {
  const found = all(DATE, text);
  const named: Named[] = [];
  for (let i = 0; i < found.length; i++) {
    const m = found[i]!;
    const next = found[i + 1];
    const end = m.index! + m[0].length;
    if (next && /^\s*(?:-|til(?: og med)?)\s*$/i.test(text.slice(end, next.index))) {
      named.push({ at: m.index!, end: next.index! + next[0].length, dates: rangeOf(m, next, changed), range: true });
      i++;
      // "3. januar, 7. februar og 5. december 2027": the year stands last
    } else named.push({ at: m.index!, end, dates: datesOf(m, m.groups!.year ?? found.slice(i).find((f) => f.groups!.year)?.groups!.year, changed), range: false });
  }
  return named;
}
/** The days of the weeks a text names: "uge 7", "uge 28-31". */
function weeksIn(text: string, changed: string): string[] {
  // the week of 4 January is a year's first
  const monday = (year: number, week: number) => plusDays(`${year}-01-04`, (week - 1) * 7 - ((weekdayOf(`${year}-01-04`) + 6) % 7));
  return all(String.raw`(?<!\p{L})uge(?:rne)?\s+(\d{1,2})(?:\s*(-|og|,)\s*(\d{1,2}))?(?!\d)`, text).flatMap(([, a, to, b]) => {
    const weeks = b === undefined ? [Number(a)] : to === "-" ? Array.from({ length: Math.max(0, Number(b) - Number(a) + 1) }, (_, i) => Number(a) + i) : [Number(a), Number(b)];
    return weeks.flatMap((week) => {
      const year = Number(changed.slice(0, 4));
      const first = [monday(year, week), monday(year + 1, week)].find((d) => d >= plusDays(changed, -60))!;
      return Array.from({ length: 7 }, (_, i) => plusDays(first, i));
    });
  });
}

/** The days of a line that is nothing but a date. */
export const datesOfLine = (line: string, changed: string): string[] => daysIn(line, changed).flatMap((n) => (n.at === 0 && n.end === line.length ? n.dates : []));

/** What a date in a text is of when it is not the event's: a deadline, a season, a closing. */
const OTHER = /(?<!\p{L})(?:senest|inden|frist(?:en)?|fra|siden|indtil|til og med|billetsalget?|åbner|åbnede|lukke[rt]|slutter|ændre[ts])(?!\p{L})/iu;
/** The same, of a date with an hour: "senest den 3. januar kl. 12". */
const DEADLINE = /(?<!\p{L})(?:senest|inden|frist(?:en)?|billetsalget?|salget)(?!\p{L})/iu;
/** What says that an event is off, not only that it may be. */
const CALLED_OFF = /(?<!\p{L})(?:aflyst|aflyses|udskudt|udskydes|udgår)(?!\p{L})/iu;
const MAY_BE = /(?<!\p{L})(?:hvis|såfremt|ved|bliver|skulle|kan)(?!\p{L})/iu;
/** What says it of some days of a weekly event. */
const EXCEPT = /(?<!\p{L}|efter\s)(?:ikke(?!\s+glip)|ingen|undtag\p{L}*|bortset|lukket|(?:sommer|vinter|jule)?(?:ferie(?:n|r|lukket)?|pause))(?!\p{L})/iu;
const PERIOD = new RegExp(`(?<!\\p{L})(?:u?lige\\s+uge|\\p{L}*ferie|${MONTHS.join("|")})`, "iu");
const sentences = (line: string): string[] => line.split(/(?<=[.!?])\s+(?=\p{Lu})/u);
/** Whether a page says that its event is off, all of it: it names no day it is of, or the day a single event is moved to. */
export const isCalledOff = (lines: string[], weekly: boolean): boolean =>
  lines.flatMap(sentences).some((s) => CALLED_OFF.test(s) && !MAY_BE.test(s) && (all(DATE, s).length === 0 || (!weekly && /udsk/i.test(s))));

const COUNTS: Record<string, number> = { et: 1, ét: 1, to: 2, tre: 3, fire: 4 };

/** The showings a day has when the hours stand apart from the day: "Tid: kl. 16.30-19.00" under a line that says for whom, or a programme under "Arrangement 1". */
function slotsOf(lines: string[]): { span: Span; label: string | null }[] {
  const slots: { span: Span; label: string | null }[] = [];
  for (const [i, line] of lines.entries()) {
    const time = /^tid(?:spunkt)?:?\s*kl\.?\s*(.+)$/iu.exec(line);
    if (time) for (const span of spansOf(time[1]!)) slots.push({ span, label: lines[i - 1] ?? null });
    if (/^arrangement \d$/i.test(line)) {
      // its programme: the lines after it that begin with a time
      const after = lines.slice(i + 1);
      const end = after.findIndex((l) => !new RegExp(`^${HOUR}\\s*-\\s*${HOUR}:`).test(l));
      const program = after.slice(0, end === -1 ? undefined : end).flatMap((l) => spansOf(l.split(/:\s/)[0]!).slice(0, 1));
      if (program[0]) slots.push({ span: { start: program[0].start, end: program.at(-1)!.end }, label: line });
    }
  }
  return slots;
}

/** A day written in a way `whenOf` does not read: "16/1 kl. 18", "16. jan. kl. 18", "Tirsdage kl. 18", "hver anden tirsdag", "i lige uger". */
const OTHERWISE = new RegExp(
  String.raw`(?<![\d/])\d{1,2}(?:\/\d{1,2}|\.?\s*(?:jan|feb|mar|apr|jun|jul|aug|sept?|okt|nov|dec))(?![\p{L}\d]).*kl\.?\s*\d|(?<!\p{L})${WEEKDAY}(?:e|en|ene)?:?\s+(?:fra\s+)?${CLOCK}|(?<!\p{L})(?:hver\s+(?:anden|første|sidste)\s+${WEEKDAY}|u?lige\s+uge)`,
  "iu",
);
export const hasOtherDate = (lines: string[]): boolean => lines.some((l) => OTHERWISE.test(l));

/** When a page's event is, from its lines (`plain`) and the day the page was last changed. */
export function whenOf(lines: string[], changed: string): When {
  const RULE = String.raw`(?<!\p{L})hver\s+(${WEEKDAY})(?:\s*(?:,|og)\s*(?:hver\s+)?(${WEEKDAY}))?(?!\p{L})(?:\s+aften)?(?:\s+fra)?(?:\s+(${CLOCK}))?`;
  const weekly = new Map<number, Span[]>();
  for (const m of lines.filter((l) => !/(?<!\p{L})u?lige\s+uge/iu.test(l)).flatMap((l) => all(RULE, l))) {
    const spans = m[3] ? spansOf(m[3].replace(/^kl(?:okken|\.)?/i, "")) : [];
    for (const name of [m[1], m[2]]) {
      if (!name) continue;
      const day = WEEKDAYS.indexOf(name.toLowerCase());
      const before = weekly.get(day) ?? [];
      weekly.set(day, [...before, ...spans.filter((s) => !before.some((b) => b.start === s.start))]);
    }
  }
  const timed: Showing[] = [];
  const untimed: { date: string; count: number | null }[] = [];
  const off: string[] = [];
  const season: Season = { from: null, to: null };
  let unread = false;
  for (const sentence of lines.flatMap(sentences)) {
    const named = daysIn(sentence, changed);
    const rule = all(RULE, sentence).length > 0;
    const except = (weekly.size > 0 && EXCEPT.exec(sentence)) || (MAY_BE.test(sentence) ? null : CALLED_OFF.exec(sentence));
    if (except) {
      // "Hver tirsdag fra 5. januar til 27. april, dog ikke 16. februar": what stands before it is the rule's own
      const from = rule ? except.index : 0;
      const days = [...named.filter((n) => n.at >= from).flatMap((n) => n.dates), ...weeksIn(sentence.slice(from), changed)];
      off.push(...days);
      if (weekly.size && days.length === 0 && PERIOD.test(sentence.slice(from))) unread = true;
    }
    // in the sentence of a weekly rule "fra" and "til" are its season, and no date is a showing of its own
    if (rule) {
      for (const { at, dates, range } of named.filter((n) => !except || n.at < except.index)) {
        const word = /(?<!\p{L})(fra|til)(?:\s+og\s+med)?\s*$/iu.exec(sentence.slice(0, at))?.[1]?.toLowerCase();
        if (range || word === "fra") season.from = dates[0] ?? null;
        if (range || word === "til") season.to = dates.at(-1) ?? null;
      }
    }
    if (rule || (except && weekly.size)) continue;
    for (const { at, end, dates } of named) {
      const hours = new RegExp(`^,?\\s*(?:fra\\s+)?(${CLOCK})`, "iu").exec(sentence.slice(end))?.[1];
      if (hours) {
        if (DEADLINE.test(sentence.slice(0, at))) continue;
        for (const date of dates) for (const span of spansOf(hours.replace(/^kl(?:okken|\.)?/i, ""))) timed.push({ date, span, label: null });
      } else if (!OTHER.test(sentence)) {
        const count = /(?<!\p{L})(\p{L}+) arrangement(?:er)? pr\.? dato/iu.exec(sentence)?.[1]?.toLowerCase();
        for (const date of dates) untimed.push({ date, count: count ? (COUNTS[count] ?? null) : null });
      }
    }
  }
  // A date with its hours beside it is the event's; the others are then only mentioned.
  const slots = slotsOf(lines);
  const showings = timed.length
    ? timed
    : untimed.flatMap(({ date, count }): Showing[] =>
        // fewer showings that day than the page has programmes for, and it does not say which: no hour
        slots.length && (count === null || count === slots.length) ? slots.map((s) => ({ date, ...s })) : [{ date, span: null, label: null }],
      );
  const seen = new Set<string>();
  return {
    showings: showings.filter((s) => !seen.has(`${s.date} ${s.span?.start}`) && seen.add(`${s.date} ${s.span?.start}`)),
    weekly: [...weekly].map(([weekday, spans]) => ({ weekday, spans })),
    season,
    off,
    unread,
  };
}

/** What is shut on its own, while the hall is open. */
const PART = /(?<!\p{L})(?:\p{L}*bassin\p{L}*|caf[eé]\p{L}*|billet\p{L}*|\p{L}*udlejning\p{L}*)(?!\p{L})/iu;
/**
 * The days a hall keeps other hours, from the lines of its opening hours: "24.-26. december LUKKET", "27.-30. december kl. 9-17",
 * "D. 24. december til og med 1. januar: LUKKET", "Skøjtehallen er lukket d. 16. januar", "5. januar lukker vi kl. 16". The hour it closes; null when it does not open.
 */
export function specialDays(lines: string[], changed: string): Map<string, string | null> {
  const days = new Map<string, string | null>();
  for (const line of lines) {
    const named = daysIn(line, changed);
    const shut = /(?<!\p{L})lukket(?!\p{L})/iu.test(line) && !PART.test(line);
    for (const [i, { at, end, dates }] of named.entries()) {
      const rest = line.slice(end, named[i + 1]?.at);
      // "Skærtorsdag den 25. marts: kl. 10-16", but not "Åbningstider (3. oktober til 25. april)"
      const spans = i || /^(?:fra\s+|\p{L}*|.*dag[,:]?\s+)$/iu.test(line.slice(0, at)) ? spansOf(rest).filter((s) => s.end) : [];
      const early = PART.test(line) ? undefined : new RegExp(`(?<!\\p{L})lukker(?!\\p{L})[^.]*?kl\\.?\\s*(${HOUR})`, "iu").exec(rest)?.[1];
      if (shut || early || spans.length) for (const date of dates) days.set(date, spans.at(-1)?.end ?? (early ? clock(early) : null));
    }
  }
  return days;
}

/** The days the halls are shut or keep to themselves every year, when no page says otherwise. */
const HOLIDAYS = ["12-24", "12-25", "12-26", "12-31", "01-01"];
/** Whether a weekly showing is held on a day, by the hall's special hours. */
export function isHeld(date: string, span: Span | null, special: Map<string, string | null>): boolean {
  if (HOLIDAYS.includes(date.slice(5))) return false;
  if (!special.has(date)) return true;
  const closes = special.get(date)!;
  return closes !== null && (span === null || (span.end ? span.end <= closes : span.start < closes));
}
