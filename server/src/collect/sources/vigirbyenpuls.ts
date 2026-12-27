/**
 * An event at one of Aarhus Kommune's swimming halls or ice rinks (Aarhus Skøjtehal, and the outdoor one by Musikhuset),
 * from each hall's own page of events on vigirbyenpuls.dk: saunagus, a gus evening with a theme, yoga in the hall, a disco
 * on the ice, a pool party. A weekly one is a rule on its page ("Hver tirsdag kl. 18"), which the CLI turns into dates,
 * without the days the page excepts and those the hall is shut or closes early. Aarhus Skøjtehal's discos stand on its page
 * of opening hours.
 * Collected: what has its day on its page; not what has it only in the ticket shop (the shop's robots.txt keeps us out),
 * the halls' courses and teams, their opening hours, or a birthday to hold there.
 */
import type { SourceDef } from "./source";

/** Words in a title and the category they give. */
const CATEGORIES: [RegExp, string][] = [
  [/yoga/i, "Yoga"],
  [/skøjt|isdisco/i, "Skøjteløb"],
  [/fastelavn/i, "Fastelavn"],
];
const KIDS = /(?<!\p{L})(?:børn|klasse|pool party|familiedisco)(?!\p{L})|fastelavn/iu;

const source: SourceDef = {
  name: "Vigirbyenpuls",
  row: (e) => {
    const own = CATEGORIES.filter(([re]) => re.test(e.title)).map(([, c]) => c);
    const gus = /gus(?!\p{L})/iu.test(`${e.title} ${e.description ?? ""}`);
    return { categories: gus ? [...own, "Saunagus"] : own, audience: KIDS.test(e.title) ? ["børn"] : [], indoor: !/^skøjtebane/i.test(e.venue) };
  },
};
export default source;
