/**
 * One start of an event at Christiansborg Slot, Amalienborgmuseet or Rosenborg Slot, from Den Kongelige Samling's own calendar: a special tour, slow looking, a talk, a wine tasting, a concert, a holiday activity. A price "+ entré" is not all one pays: the price text says it.
 * Collected: what the three royal castles in Copenhagen hold at a set time; no exhibitions, no tours held every day, nothing for members only, and of a series held on "selected days" only the first.
 */
import type { SourceDef } from "./source";

/** The calendar sorts its events by series; what those are whose name does not say it ("Kgl Sans" and "Særarrangement" hold all sorts). */
const KINDS: [string, RegExp][] = [
  ["Omvisning", /rundvisning|omvisning|^kongens have$/i],
  ["Foredrag", /^(?:morgen)?kammeret$|litteratursalon/i],
  ["Smagning", /^spisekammeret$/i],
  ["Koncert", /^musikkammeret$/i],
  ["Workshop", /^kgl værksted$/i],
];

const source: SourceDef = {
  name: "Den Kongelige Samling",
  row: (e) => {
    const type = e.type ?? "";
    return { categories: KINDS.filter(([, re]) => re.test(type)).map(([kind]) => kind), audience: /børn|familie/i.test(`${type} ${e.title}`) ? ["børn"] : [], indoor: !/^kongens have$/i.test(type) };
  },
};
export default source;
