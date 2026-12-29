/**
 * What KultuNaut's day holds, without what has been going on since before it. An event with no hour and no text is left out: the website shows none without a start.
 */
import { base, describe, hhmm } from "../normalise";
import type { Item } from "../types";
import type { Raw, SourceDef } from "./source";

function items(raw: Raw, date: string): Item[] {
  return (raw?.events ?? [])
    // without an hour or a text to read one in, it could never be shown
    .filter((e: Raw) => !e.ongoing && (e.time || e.description))
    .map((e: Raw) => {
      const genres = String(e.genre ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      const times = (e.times ?? []) as { time: string; endTime: string | null }[];
      return base({
        id: `kultunaut:${e.id}`, source: "kultunaut", title: e.title, date: e.date ?? date, time: hhmm(e.time), endTime: hhmm(times.length > 1 ? times.at(-1)!.endTime : e.endTime),
        ...(times.length > 1 && { times: times.map((t) => t.time), endTimes: times.map((t) => t.endTime) }),
        venue: e.venue ?? null, area: e.area ?? "kbh", categories: genres, audience: genres.some((g) => /børn/i.test(g)) ? ["børn"] : [],
        indoor: genres.some((g) => /biograf|film|teater|udstilling|foredrag/i.test(g)) ? true : null,
        url: e.url ?? null, extra: describe(e.description),
      });
    });
}

const source: SourceDef = {
  name: "KultuNaut",
  command: (date) => ["event", "list", "--from", date, "--all"],
  perDate: true,
  items,
};
export default source;
