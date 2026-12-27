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
const CLOCK = String.raw`kl\.?\s*(?:${SPAN})(?:\s*(?:,|og)\s*(?:${SPAN}))*`;
/** "2.", "27. og 28.", "24.-26." and the month, with the weekday before it and the year after it when they are there */
const DATE = String.raw`(?:(?<weekday>${WEEKDAY})\s+)?(?:den\s+|d\.\s*)?(?<days>\d{1,2}\.(?:\s*(?:,|og|-)\s*\d{1,2}\.)*)\s*(?<month>${MONTHS.join("|")})(?!\p{L})(?:\s+(?<year>\d{4}))?`;

/** A start and an end, "HH:MM". */
export type Span = { start: string; end: string | null };
/** One showing: `label` is what the page calls it when a day has several ("For 1.-3. klasse"). */
export type Showing = { date: string; span: Span | null; label: string | null };
/** Every week on `weekday` (0 is Sunday). No spans: the page names no hour. */
export type Weekly = { weekday: number; spans: Span[] };
export type When = { showings: Showing[]; weekly: Weekly[] };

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
  const numbers = [...days!.matchAll(/(-)?\s*(\d{1,2})\./g)].reduce<number[]>((ns, [, dash, n]) => {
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

/** What a date in a text is of when it is not the event's: a deadline, a season, a closing. */
const OTHER = /(?<!\p{L})(?:senest|inden|frist(?:en)?|fra|siden|indtil|til og med|billetsalget?|åbner|åbnede|lukke[rt]|slutter|ændre[ts])(?!\p{L})/iu;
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

/** A day written in a way `whenOf` does not read, with an hour after it: "16/1 kl. 18", "16. jan. kl. 18". */
const OTHERWISE = /(?<![\d/])\d{1,2}(?:\/\d{1,2}|\.?\s*(?:jan|feb|mar|apr|jun|jul|aug|sept?|okt|nov|dec))(?![\p{L}\d]).*kl\.?\s*\d/iu;
export const hasOtherDate = (lines: string[]): boolean => lines.some((l) => OTHERWISE.test(l));

/** When a page's event is, from its lines (`plain`) and the day the page was last changed. */
export function whenOf(lines: string[], changed: string): When {
  const weekly = new Map<number, Span[]>();
  const timed: Showing[] = [];
  const untimed: { date: string; count: number | null }[] = [];
  for (const line of lines) {
    for (const m of all(String.raw`(?<!\p{L})hver\s+(${WEEKDAY})(?:\s*(?:,|og)\s*(?:hver\s+)?(${WEEKDAY}))?(?!\p{L})(?:\s+aften)?(?:\s+(${CLOCK}))?`, line)) {
      const spans = m[3] ? spansOf(m[3].replace(/^kl\.?/i, "")) : [];
      for (const name of [m[1], m[2]]) {
        if (!name) continue;
        const day = WEEKDAYS.indexOf(name.toLowerCase());
        const before = weekly.get(day) ?? [];
        weekly.set(day, [...before, ...spans.filter((s) => !before.some((b) => b.start === s.start))]);
      }
    }
    for (const sentence of line.split(/(?<=[.!?])\s+(?=\p{Lu})/u)) {
      const found = all(DATE, sentence);
      for (const [i, m] of found.entries()) {
        // "3. januar, 7. februar og 5. december 2027": the year stands last
        const year = m.groups!.year ?? found.slice(i).find((f) => f.groups!.year)?.groups!.year;
        const dates = datesOf(m, year, changed);
        const hours = new RegExp(`^,?\\s*(?:fra\\s+)?(${CLOCK})`, "iu").exec(sentence.slice(m.index! + m[0].length))?.[1];
        if (hours) for (const date of dates) for (const span of spansOf(hours.replace(/^kl\.?/i, ""))) timed.push({ date, span, label: null });
        else if (!OTHER.test(sentence)) {
          const count = /(?<!\p{L})(\p{L}+) arrangement(?:er)? pr\.? dato/iu.exec(sentence)?.[1]?.toLowerCase();
          for (const date of dates) untimed.push({ date, count: count ? (COUNTS[count] ?? null) : null });
        }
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
  };
}

/** The days a hall keeps other hours, from the lines of its opening hours: "24.-26. december LUKKET", "27.-30. december kl. 9-17". The hour it closes; null when it does not open. */
export function specialDays(lines: string[], changed: string): Map<string, string | null> {
  const days = new Map<string, string | null>();
  for (const line of lines) {
    const m = new RegExp(`^${DATE}`, "iu").exec(line);
    if (!m) continue;
    const rest = line.slice(m[0].length);
    const spans = spansOf(rest).filter((s) => s.end);
    if (!/lukket/i.test(rest) && spans.length === 0) continue;
    for (const date of datesOf(m, m.groups!.year, changed)) days.set(date, spans.length ? spans.at(-1)!.end : null);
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
