// Pure helpers that turn a showing in ARoS's calendar, and its event's own page, into the command's row.

export const ORIGIN = "https://www.aros.dk";
/**
 * The pause before each event page, and how long after its start a run still asks for one (the website's collector gives
 * a run 120 s). Tests change both.
 */
export const timing = { pauseMs: 1000, maxMs: 80_000 };

type Text = string | null | undefined;
/** A showing as the calendar has it. */
export type Entry = { date: string; timeLabel?: Text; title: string; description?: Text; categoryLabels?: string[] | null; url: string };
/** What its own page adds. */
export type Page = { facts: { label: string | null; value: string | null }[]; ticket: string | null; texts: { lines: string[] }[] };

export type Showing = {
  /** Its page's address: every showing has its own. */
  id: string;
  title: string;
  soldOut: true | null;
  cancelled: boolean;
  date: string;
  time: string | null;
  endTime: string | null;
  categories: string[];
  summary: string;
};
export type Row = Omit<Showing, "summary"> & {
  venue: "ARoS";
  address: "Aros Allé 2, 8000 Aarhus C";
  area: "aarhus";
  room: string | null;
  priceDKK: number | null;
  free: boolean | null;
  priceText: string | null;
  ageFrom: number | null;
  url: string;
  ticketUrl: string | null;
  description: string | null;
};

export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const oneLine = (s: Text) => (s ?? "").replace(/\s+/g, " ").trim();

const STATUS = /^(udsolgt|aflyst|udskudt)(?!\p{L})[\s·:!–-]*/iu;
/** The title without the status the museum puts before it ("UDSOLGT · Morgenyoga"), and that status. */
export function statusOf(raw: string): Pick<Row, "title" | "soldOut" | "cancelled"> {
  const title = oneLine(raw);
  const status = STATUS.exec(title);
  const soldOut = /^udsolgt/i.test(status?.[0] ?? "");
  return { title: title.slice(status?.[0].length ?? 0), soldOut: soldOut || null, cancelled: !!status && !soldOut };
}

/** "Kl. 19:00 - 19:45" as its start and its end. */
export function hoursOf(label: Text): Pick<Row, "time" | "endTime"> {
  const m = /^kl\.?\s*(\d{1,2})[:.](\d{2})(?:\s*[-–]\s*(\d{1,2})[:.](\d{2}))?$/i.exec(oneLine(label));
  return { time: m ? `${m[1]!.padStart(2, "0")}:${m[2]}` : null, endTime: m?.[3] ? `${m[3].padStart(2, "0")}:${m[4]}` : null };
}

/** One showing of the calendar; null for one with no readable day, title or page, which the command counts as unreadable. */
export function showingOf(e: Entry): Showing | null {
  const id = /^\/kalender\/([^/?#]+)\/?$/.exec(e.url)?.[1];
  const date = e.date.slice(0, 10);
  const status = statusOf(e.title);
  if (!id || !isRealDate(date) || !status.title) return null;
  return { id, ...status, date, ...hoursOf(e.timeLabel), categories: (e.categoryLabels ?? []).map(oneLine).filter(Boolean), summary: oneLine(e.description) };
}

const factOf = (page: Page, label: string): string | null => page.facts.find((f) => f.label?.toLowerCase() === label)?.value || null;

/** "50 kr.", "175kr.", "kr. 50". */
const AMOUNT = /(?<!\p{L})kr\.?\s*(\d{1,3}(?:\.\d{3})+|\d+)|(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{2})?\s*kr(?!\p{L})/giu;

/**
 * The price as the page has it. Of two amounts ("25 kr. med årskort / 50 kr. uden årskort") the highest is the one without
 * the annual pass. Most come on top of the museum's own ticket, which the text says ("Ex. entré til museet"). "Gratis med
 * årskort eller efter betalt entré" is not free, since the entrance is paid: `free` is null then, and true only for a
 * "gratis" with no such condition.
 */
export function priceOf(text: string | null): Pick<Row, "priceDKK" | "free" | "priceText"> {
  const amounts = [...(text ?? "").matchAll(AMOUNT)].map((m) => Number((m[1] ?? m[2])!.replace(/\./g, "")));
  if (amounts.length > 0) return { priceDKK: Math.max(...amounts), free: false, priceText: text };
  const conditions = /entr[ée]|årskort|medlem/i;
  // The place for the price has other things now and then: "Fredag den 22. januar".
  if (!text || !(/gratis/i.test(text) || conditions.test(text))) return { priceDKK: null, free: null, priceText: null };
  return conditions.test(text) ? { priceDKK: null, free: null, priceText: text } : { priceDKK: 0, free: true, priceText: text };
}

/** Only for those with the museum's annual pass: marked so, unless the price has one for others too; or "Gratis for medlemmer". */
export function forMembers(categories: readonly string[], price: string | null): boolean {
  if (categories.includes("For dig med årskort")) return !/uden årskort/i.test(price ?? "");
  return /^gratis (?:for medlemmer|med årskort)(?!\s+eller)/i.test(price ?? "");
}

/**
 * A showing with its event's page as a row; null for one only members can come to. `own`: the page is this showing's, not
 * another day's of the same event, whose ticket link is for that day.
 */
export function toRow({ summary, ...showing }: Showing, page: Page, own: boolean): Row | null {
  const price = factOf(page, "pris");
  if (forMembers(showing.categories, price)) return null;
  const text = page.texts.flatMap((t) => t.lines).join("\n");
  // The calendar's sentence is often the text's first.
  const description = text.startsWith(summary) ? text : [summary, text].filter(Boolean).join("\n");
  const age = /(?:aldersgrænse|børn|unge) (?:på|fra|over) (\d{1,2}) år/i.exec(description);
  return {
    ...showing,
    venue: "ARoS",
    address: "Aros Allé 2, 8000 Aarhus C",
    area: "aarhus",
    room: factOf(page, "placering"),
    ...priceOf(price),
    ageFrom: age ? Number(age[1]) : null,
    url: `${ORIGIN}/kalender/${showing.id}/`,
    ticketUrl: own && page.ticket?.startsWith("https://") ? page.ticket : null,
    description: description || null,
  };
}
