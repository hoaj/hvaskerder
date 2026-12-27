// The days a weekly night falls on, and the days a page says that the bar is closed.

export const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
export const nextDay = (s: string) => new Date(Date.parse(`${s}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/**
 * Christmas and New Year, when a weekly night is not given: no page here says that it is held then. An event with a date of
 * its own (a concert) is not affected.
 */
const HOLIDAYS = ["12-24", "12-25", "12-26", "12-31", "01-01"];

/** Whether a night on these weekdays (1 is Monday, 7 Sunday) is given on `date`. */
export const fallsOn = (days: readonly number[], date: string): boolean => days.includes(new Date(`${date}T12:00:00Z`).getUTCDay() || 7) && !HOLIDAYS.includes(date.slice(5));

export type Span = { from: string; to: string };
const MONTHS = ["jan(?:uar)?", "feb(?:ruar)?", "mar(?:ts)?", "apr(?:il)?", "maj", "juni?", "juli?", "aug(?:ust)?", "sept?(?:ember)?", "okt(?:ober)?", "nov(?:ember)?", "dec(?:ember)?"];
/** "24. december 2026", "24 dec", "24/12", and the "24." of "24.-26. december", whose month comes with a later one. */
const DAY = new RegExp(String.raw`(?<![\d.:/])(\d{1,2})\.?(?:\s*/\s*(\d{1,2})(?!\d)|\s*(${MONTHS.join("|")})(?!\p{L})\.?)?(?:[\s/-]*(\d{4})(?!\d))?(?![\d:])`, "giu");
/** What may stand right before a day: "mandag den ", "d. ". */
const THE = String.raw`(?:(?:man|tirs|ons|tors|fre|lør|søn)dag\s+)?(?:den\s+|d\.\s*)?`;
const TO = new RegExp(String.raw`^\s*(?:[-–—]|til(?:\s+og\s+med)?|t\.?\s?o\.?\s?m\.?)\s*${THE}$`, "iu");
const AND = new RegExp(String.raw`^\s*(?:,|og|&|samt)\s*${THE}$`, "iu");
/** "between the 23rd and the 4th" is a period, not two days. */
const BETWEEN = new RegExp(String.raw`(?<!\p{L})mellem\s+${THE}$`, "iu");
/** A day on its own after one of these is where something begins or ends, not the day it is closed. */
const ONE_END = new RegExp(String.raw`(?<!\p{L})(?:fra|til|indtil|siden|før|efter|med|mellem|t\.?\s?o\.?\s?m\.?)\s+${THE}$`, "iu");

const CLOSED = /(?<!\p{L})(?:(?!udelukket)\p{L}*lukket(?!\s+(?:selskab|fest|arrangement))|aflys(?:t|es)|udgår|ingen\s+[\p{L}-]*(?:quiz|bingo|banko|karaoke|open\s?mic|stand-?up|turnering|løb)|(?:holder|på)\s+\p{L}*(?:ferie|pause)|(?:jule|vinter|påske|sommer)(?:ferie|pause))(?!\p{L})/iu;
const OPEN_AGAIN = /(?<!\p{L})(?:åbner|åbent|åben|igen|tilbage)(?!\p{L})/iu;
const WEEKDAY = /(?<!\p{L})(?:man|tirs|ons|tors|fre|lør|søn)(?:dag(?:e|en|ene)?(?!\p{L})|(?=\s*[.:–-]))/iu;
/** Days that are left out anyway. */
const HOLIDAY_NAME = /(?<!\p{L})(?:jule-?|nytårs)(?:aften(?:sdag)?|dag)(?!\p{L})/iu;
/** "from Christmas Eve to New Year's Day": the days between two holidays too. Not "til kl. 14". */
const PERIOD = /(?<!\p{L})(?:fra|til|indtil|mellem|siden|efter)(?!\p{L})(?!\s+kl)/iu;
/** An ordinary week's "Lukket" on a line of its own, whose weekday is the line before. */
const ALONE = /^\P{L}*lukket\P{L}*$/iu;

/** The day without a year that is nearest `near`. */
function dated(day: string, month: number, year: string | undefined, near: string): string | null {
  const y = Number(near.slice(0, 4));
  const away = (d: string) => Math.abs(Date.parse(d) - Date.parse(near));
  return (year ? [Number(year)] : [y - 1, y, y + 1])
    .map((n) => `${n}-${String(month).padStart(2, "0")}-${day.padStart(2, "0")}`)
    .filter(isRealDate)
    .sort((a, b) => away(a) - away(b))[0] ?? null;
}

/** The days that a text which says "closed" names, [] for none; null when it names one in a way not understood here. */
function spansOf(whole: string, now: string): Span[] | null {
  const again = OPEN_AGAIN.exec(whole);
  const text = again ? whole.slice(0, again.index) : whole;
  const found = [...text.matchAll(DAY)].map((m) => ({
    at: m.index,
    end: m.index + m[0].length,
    day: m[1]!,
    month: m[2] ? Number(m[2]) : m[3] ? MONTHS.findIndex((x) => new RegExp(`^${x}$`, "iu").test(m[3]!)) + 1 : 0,
    year: m[4],
  }));
  const between = (i: number) => text.slice(found[i]!.end, found[i + 1]?.at);
  // "24., 25. og 26. december": a number joined to the next one has its month; any other number is no day
  for (let i = found.length - 2; i >= 0; i--) {
    if (!found[i]!.month && (TO.test(between(i)) || AND.test(between(i)))) Object.assign(found[i]!, { month: found[i + 1]!.month, year: found[i + 1]!.year });
  }
  const spans: Span[] = [];
  for (let i = 0; i < found.length; i++) {
    const first = found[i]!;
    if (!first.month) continue;
    const last = found[i + 1]?.month && (TO.test(between(i)) || (BETWEEN.test(text.slice(0, first.at)) && AND.test(between(i)))) ? found[++i]! : undefined;
    // "from the 22nd, open again on the 5th": the days between are meant, but the page does not say which is the last
    if (!last && (again || ONE_END.test(text.slice(0, first.at)))) return null;
    const from = dated(first.day, first.month, first.year, now);
    let to = last ? from && dated(last.day, last.month, last.year, from) : from;
    if (last && !last.year && from && to && to < from) to = dated(last.day, last.month, String(Number(to.slice(0, 4)) + 1), from);
    if (!from || !to || to < from) return null;
    spans.push({ from, to });
  }
  // the only day it names is the one it opens on
  return spans.length === 0 && again && [...whole.matchAll(DAY)].some((m) => m[2] || m[3]) ? null : spans;
}

/**
 * The days on which the page says that it is closed, that a night is off or that there is a break. `unclear` is the first
 * line that says so in words not understood here: any day may then be meant. "Søndag: lukket" is an ordinary week's.
 */
export function closedOf(lines: readonly string[], now: string): { closed: Span[]; unclear: string | null } {
  const closed: Span[] = [];
  let unclear: string | null = null;
  /** The days of the first of these texts that names any. */
  const named = (...texts: string[]) => texts.map((t) => spansOf(t, now)).find((s) => s === null || s.length > 0);
  for (const [i, line] of lines.entries()) {
    if (!CLOSED.test(line)) continue;
    // "Lukket" may stand on a line of its own, after its day or before it
    const before = lines[i - 1] ?? "";
    let spans = named(line, before);
    const everyWeek = /lukket/iu.test(line) && WEEKDAY.test(ALONE.test(line) ? `${before}\n${line}` : line);
    if (spans === undefined && (everyWeek || (HOLIDAY_NAME.test(line) && !PERIOD.test(line)))) continue;
    spans ??= named(lines[i + 1] ?? "");
    if (spans) closed.push(...spans);
    else unclear ??= line;
  }
  return { closed, unclear };
}
