/**
 * A showing at ARoS, Aarhus's art museum, from its own calendar: a guided tour, yoga or music in the dome As Seen Below, a talk, a workshop, an opening, the children's open workshop in the school holidays (a row a day). "Gratis med årskort eller efter betalt entré" is not free, since the entrance is paid: the price text says it.
 * Collected: all that is in the calendar, one row per showing, but what is only for those with the museum's annual pass; the exhibitions are not in it.
 */
import type { SourceDef } from "./source";

const KIDS = "Børn og familier";

const source: SourceDef = {
  name: "ARoS",
  row: (e) => ({
    audience: e.categories.includes(KIDS) ? ["børn"] : [],
    categories: e.categories.filter((c: string) => c !== KIDS && c !== "For dig med årskort"),
    // the dome has an open roof
    indoor: /tagterrasse/i.test(e.room ?? "") ? false : /as seen below/i.test(e.room ?? "") ? null : true,
  }),
};
export default source;
