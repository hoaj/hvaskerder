/**
 * Dance in Aarhus from DanseParaplyen, the calendar the city's dance societies share: practice evenings anyone may join, Balkan and folk dance, balls, 5Rhythms, a single workshop, a language exchange.
 * Collected: its events in the municipality; the CLI leaves out other towns, auditions, general meetings, courses and workshops of several days. An event of several days is on its first day.
 */
import type { SourceDef } from "./source";

/** Words in a title and the category they give. */
const CATEGORIES: [RegExp, string][] = [
  [/practice|lindy lab/i, "Social dans"],
  [/balkan/i, "Folkedans"],
  [/(?<!\p{L})(?:nytårs|jule|forårs|sommer|høst|folke)?bal(?!\p{L})/iu, "Bal"],
  [/workshop/i, "Danseworkshop"],
  [/language exchange/i, "Sprogcafé"],
  [/festival/i, "Festival"],
  [/fest(?!\p{L})|party/iu, "Fest"],
];

const source: SourceDef = {
  name: "DanseParaplyen",
  row: (e) => ({
    categories: CATEGORIES.filter(([re]) => re.test(e.title)).map(([, c]) => c),
    indoor: /(?<!\p{L})(?:outdoors?|open[- ]air|udendørs)(?!\p{L})/iu.test(`${e.title} ${e.description ?? ""}`) ? null : true,
  }),
};
export default source;
