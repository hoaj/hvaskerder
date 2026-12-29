/**
 * A film showing at Vester Vov Vov, the café cinema on Absalonsgade in Vesterbro, from its ticket app's programme (ebillet): art-house and Danish films, BørneBiffen for small children on Saturdays, special screenings; a week or so ahead, with prices.
 * Collected: the film showings of Vester Vov Vov.
 */
import type { SourceDef } from "./source";

const source: SourceDef = {
  name: "Vester Vov Vov",
  venue: "Cafébiograf Vester Vov Vov",
  row: (e) => ({ categories: ["Film"], audience: /børnebiffen/i.test(e.title) ? ["børn"] : [] }),
};
export default source;
