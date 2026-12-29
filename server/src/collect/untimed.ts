/**
 * The 14 days' events that have no start time, kept in one GitHub issue for the maintainer routine: no source gave one
 * and the analysis read none in the text, so the website leaves them out (makeDay in ../api). The routine makes the
 * source read the time, or leave out what has none. The issue follows the list, and closes when it is empty.
 */
import type { City } from "../../cities/city";
import { analysesOf } from "../api";
import { days } from "../clock";
import { placedDay } from "../places";
import { maySend } from "../places/query";
import type { Store } from "../store";

export const UNTIMED_TITLE = "events without a start time";
export const UNTIMED_LABEL = "untimed";
const EXAMPLES = 3;

export interface Untimed {
  source: string;
  /** How many events of the 14 days, a series' dates each. */
  count: number;
  events: { day: string; title: string | null; url: string }[];
}

/**
 * By source, each source of such an event: any of them may learn its time. `analysed`: an event is not counted before
 * the analysis has been asked about it, since it may read the time. The issue is public: a title only Billetto's or
 * KultuNaut's rows give is left out, since the organisers' own text may name a person.
 */
export async function untimedEvents(store: Store, first: string, analysed: boolean): Promise<Untimed[]> {
  const found = new Map<string, Untimed>();
  for (const day of days(first)) {
    // a day takes about 0.1 s: the website answers in between
    await Bun.sleep(0);
    const placed = placedDay(store, day);
    const analyses = analysesOf(store, placed);
    placed.events.forEach((e, i) => {
      const a = analyses[i];
      if (e.start || a?.startTime || (a ? a.belongs === false : analysed)) return;
      for (const source of new Set(e.rows.map((r) => r.source))) {
        const u = found.get(source) ?? { source, count: 0, events: [] };
        u.count++;
        const url = e.links.find((l) => l.source === source)?.url;
        if (url && u.events.length < EXAMPLES && !u.events.some((x) => x.url === url)) u.events.push({ day, title: maySend({ source }) ? e.title : null, url });
        found.set(source, u);
      }
    });
  }
  return [...found.values()].sort((a, b) => b.count - a.count || a.source.localeCompare(b.source));
}

/** As code, so that a title can neither mention anybody nor link anywhere. */
const code = (s: string) => `\`${s.replace(/[`\s]+/g, " ").trim().slice(0, 120)}\``;

/** Null when there is none: the issue closes. No time in it: the same list is the same text. */
export const untimedBody = (city: City, untimed: Untimed[]): string | null =>
  !untimed.length ? null : [
    "These events of the next 14 days have no start time: no source gave one, and the analysis read none in their text. The website does not show an event without a start time, so they are missing from it.",
    "",
    ...untimed.map((u) => `- ${code(u.source)}: ${u.count} event${u.count === 1 ? "" : "s"}, such as ${u.events.map((e) => `${e.day}${e.title ? ` ${code(e.title)}` : ""} <${e.url}>`).join(", ") || "(no link)"}`),
    "",
    `For each source, find where the time is (the event's page, the source's own calendar or API) and make its skill or \`server/src/collect/sources/<source>.ts\` read it, with a test. When the source has no time for such an event (no hour at all, a guessed one), leave it out in the source instead, as \`mato\` does (#594), and say why in the source's comment. The city is ${city.id}.`,
    "",
    "Kept up to date by the website's collector, which closes it when every event has a start time.",
  ].join("\n");
