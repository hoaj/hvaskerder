/**
 * A showing at Cinemateket, the Danish Film Institute's cinema in Gothersgade, from its whole programme on DFI's data service: film classics and series, BørneBiffen and family films, talks and listening evenings in Asta Bar; months ahead, no prices.
 * data.dfi.dk does not answer the server's address (it times out), so it is read through the proxy, at 0.73 MB a reading.
 * Collected: the showings of Cinemateket; its series' names are the categories, with Film for one that shows a film (a listening evening or a talk shows none).
 */
import type { SourceDef } from "./source";

/** The series for children: BørneBiffen, the family films, the myths and fairy tales, the film clubs for 7-15 year olds. */
const KIDS = /børnebiffen|familiefilm|hobbitter|filmklub/i;

const source: SourceDef = {
  name: "Cinemateket",
  venue: "Cinemateket",
  throughProxy: true,
  row: (e) => {
    const series: string[] = e.series ?? [];
    return { categories: e.film === false ? series : ["Film", ...series], audience: series.some((s) => KIDS.test(s)) ? ["børn"] : [] };
  },
};
export default source;
