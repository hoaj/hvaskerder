/**
 * An event at Dokk1, Aarhus's main library and culture house on the harbour, from its own calendar: a talk, a concert, a
 * film, a reading for children, a workshop, a club, AppsCafé. Most is free. The calendar marks a cancelled event, which
 * KultuNaut, which lists most of them too, does not.
 * Collected: every event of the calendar, one row per date; not the exhibitions or what is for daycares and school classes.
 */
import type { SourceDef } from "./source";

const KIDS = "Børn";

const source: SourceDef = {
  name: "Dokk1",
  // Each event's own page costs a second: a visit's two weeks in one call (some 80 pages) would pass the collector's time limit.
  perDate: true,
  row: (e) => ({
    audience: e.categories.includes(KIDS) ? ["børn"] : [],
    categories: e.categories.filter((c: string) => c !== KIDS),
  }),
};
export default source;
