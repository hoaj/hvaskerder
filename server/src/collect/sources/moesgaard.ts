/**
 * An event at Moesgaard Museum in Højbjerg, from the feed of its own calendar. A tour that starts several times a day is one event with all its starts.
 * Collected: the guided tours, talks, concerts, workshops and Saturday brunches of Moesgaard Museum; its exhibitions are not in the calendar, and the journeys it sells are left out.
 */
import { base, describe, hhmm, num } from "../normalise";
import type { Item } from "../types";
import type { Raw, SourceDef } from "./source";

/** The museum's own kinds of event. A concert has none: its title says it. */
const TYPES: Record<string, string> = { guided_tour: "Omvisning", lecture: "Foredrag", workshop: "Workshop", saturday_buffet: "Brunch" };

function items(raw: Raw, date: string): Item[] {
  const events = new Map<string, Raw[]>();
  for (const e of raw?.events ?? []) if (e.date === date) events.set(e.eventId, [...(events.get(e.eventId) ?? []), e]);
  return [...events].map(([id, all]) => {
    // one start of several may be cancelled or sold out: the others say what the event is
    const on = all.some((e) => !e.cancelled) ? all.filter((e) => !e.cancelled) : all;
    const [e, last] = [on[0], on.at(-1)];
    const category = TYPES[e.type] ?? (/koncert/i.test(e.title) ? "Koncert" : null);
    return base({
      id: `moesgaard:${id}`, source: "moesgaard", title: e.title, date, time: hhmm(e.time), endTime: hhmm(last.endTime),
      ...(on.length > 1 && { times: on.map((s) => s.time), endTimes: on.map((s) => s.endTime) }),
      venue: e.venue, address: e.address, area: e.area, priceText: e.priceText, priceMin: num(e.priceDKK), priceMax: num(e.priceDKK), free: e.free, ageFrom: num(e.ageFrom),
      categories: category ? [category] : [], indoor: true, url: e.url,
      extra: { ...describe(e.description), onSale: on.every((s) => s.soldOut) ? false : null, ...(e.cancelled ? { cancelled: true } : {}) },
    });
  });
}

const source: SourceDef = {
  name: "Moesgaard Museum",
  // robots.txt: Crawl-delay: 5, Visit-time: 0000-0400
  crawlDelayMs: 5_000,
  retryDelays: [5_000, 15_000],
  visitTime: ["00:00", "04:00"],
  items,
};
export default source;
