// Pure: the discos on the ice of Aarhus Skøjtehal. The hall has no page of events: they stand on its page of opening hours,
// a part for each kind ("Fredags-isdisco", "Lørdags-isdisco") with its hours, then its dates.
import { ageOf, ORIGIN, priceOf, type Hours, type Row } from "./events";
import { datesOfLine, spansOf, specialDays, type Span } from "./when";

const PLACE = { kind: "skoejtehal-og-skoejtebane", place: "aarhus-skoejtehal" };
/** The ice hall's pages the sitemap has: its opening hours and its prices; null for one that is not there. */
export function discoPages(paths: string[]): { hours: Hours | null; prices: Hours | null } {
  const own = paths.map((p) => p.split("/").slice(1)).filter((p) => p.length === 3 && p[0] === PLACE.kind && p[1] === PLACE.place).map((p) => p[2]!);
  const of = (page: string | undefined): Hours | null => (page ? { ...PLACE, page } : null);
  return { hours: of(own.find((p) => p.endsWith("aabningstider"))), prices: of(own.find((p) => p.startsWith("priser"))) };
}

/** A line that begins with a day, in any form: "29. januar", "Fredag d. 29/1". */
const DAY_FIRST = /^(?:\p{L}+\s+)?(?:den\s+|d\.\s*)?\d{1,2}(?:\/\d|\.\s*\p{L}{3})/iu;
type Kind = { name: string; about: string[]; slots: { span: Span; text: string }[]; dates: string[] };

/** The kinds of disco with their hours and dates, from the page's lines (`plain`). None in summer, when the page has none. */
export function kindsOf(lines: string[], changed: string): Kind[] {
  const kinds: Kind[] = [];
  let kind: Kind | null = null;
  for (const line of lines) {
    if (/^\p{L}+dags-?isdisco$/iu.test(line)) kinds.push((kind = { name: line, about: [], slots: [], dates: [] }));
    else if (kind) {
      const dates = datesOfLine(line, changed);
      if (dates.length) kind.dates.push(...dates);
      // what stands after its dates is of something else
      else if (kind.dates.length) kind = null;
      else {
        kind.about.push(line);
        // "kl. 17.30-19.30 familiedisco"; "Billetsalg åbner 19.15" has no end
        for (const span of spansOf(line)) if (span.end) kind.slots.push({ span, text: line });
      }
    }
  }
  return kinds;
}

/** The discos from `from` to `to`, and whether the page tells of discos in a way that is not read here (`unread`). */
export function discosOf(page: Hours, lines: string[], changed: string, from: string, to: string): { rows: Row[]; unread: boolean } {
  const kinds = kindsOf(lines, changed);
  const special = specialDays(lines, changed);
  const rows = kinds.flatMap(({ name, about, slots, dates }) =>
    dates
      .filter((date) => date >= from && date <= to && special.get(date) !== null)
      .flatMap((date) =>
        (slots.length ? slots : [null]).map((slot): Row => ({
          id: `${page.place}-isdisco-${date}${slot ? `-${slot.span.start.replace(":", "")}` : ""}`,
          title: /familiedisco/i.test(slot?.text ?? "") ? `${name}: familiedisco` : name,
          date,
          time: slot?.span.start ?? null,
          endTime: slot?.span.end ?? null,
          venue: "Aarhus Skøjtehal",
          address: "Gøteborg Allé 15, 8200 Aarhus N",
          area: "aarhus",
          priceDKK: null,
          free: null,
          priceText: null,
          ageFrom: slot ? ageOf([slot.text]) : null,
          soldOut: null,
          cancelled: false,
          url: `${ORIGIN}/${page.kind}/${page.place}/${page.page}`,
          ticketUrl: null,
          description: [...about.filter((l) => !/^datoer /i.test(l)), ...lines.filter((l) => /entré.*isdisco/i.test(l))].join("\n") || null,
        })),
      ),
  );
  // in summer the page may still speak of the discos, without a date
  const first = lines.findIndex((l) => /isdisco/i.test(l));
  return { rows, unread: first >= 0 && kinds.every((k) => k.dates.length === 0) && lines.slice(first).some((l) => DAY_FIRST.test(l)) };
}

/** The price of a disco from the lines of the hall's prices: "Isdisco: 72 kr. - alle skal betale entré". */
export const discoPrice = (lines: string[]) => priceOf(lines.filter((l) => /^isdisco/i.test(l)));
