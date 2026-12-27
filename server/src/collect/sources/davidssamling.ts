/**
 * A date in the calendar of Davids Samling, the museum of Islamic art by Kongens Have: a free guided tour, or a talk, a film or a concert in its series Davids Bazar, whose price the calendar does not state.
 * Collected: its free tours and Davids Bazar, one row per start; no exhibitions.
 */
import type { SourceDef } from "./source";

const source: SourceDef = {
  name: "Davids Samling",
  row: (e) => ({ categories: [/omvisning/i.test(e.type) ? "Omvisning" : /film/i.test(e.title) ? "Film" : /koncert/i.test(e.title) ? "Koncert" : "Foredrag"] }),
};
export default source;
