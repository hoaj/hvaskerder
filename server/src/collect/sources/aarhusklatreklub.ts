/**
 * An open Friday at Aarhus Klatreklub in Brabrand: three hours when anyone may climb and boulder, shoes and harness lent, volunteers there to help. The days are the club calendar's, the price and who may come its front page's.
 * Collected: the entries called ÅBEN FREDAG, not in July and the Christmas holiday, which the front page excepts; not the rest of the calendar, which is for members (teams, courses, yoga, the introduction evening).
 */
import type { SourceDef } from "./source";

const source: SourceDef = {
  name: "Aarhus Klatreklub",
  row: () => ({ categories: ["Klatring"] }),
};
export default source;
