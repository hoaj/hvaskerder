/**
 * A date in the list of Den Hirschsprungske Samling, the museum in Østre Anlæg: the guided tour most Sundays, a talk, a workshop, a late opening. A tour comes with the entrance ticket, so it is not free: the price text says it.
 * Collected: its tours, talks, workshops and evenings, one row per date; no exhibitions.
 */
import type { SourceDef } from "./source";

const source: SourceDef = {
  name: "Den Hirschsprungske Samling",
  // "Arrangement" says nothing of what it is
  row: (e) => ({ categories: e.type && e.type !== "Arrangement" ? [e.type] : [] }),
};
export default source;
