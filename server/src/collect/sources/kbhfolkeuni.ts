/**
 * A single talk or a theme day at Københavns Folkeuniversitet (fukbh.dk), by a researcher or an author, mostly in Domkirkens Hus, at CBS and at Københavns Universitet. One signs up and pays for that one time, and anyone may.
 * Collected: what it holds once in Copenhagen and Frederiksberg; no courses of several meetings, no weeks, and nothing in other towns.
 */
import type { SourceDef } from "./source";

/** What is no talk, or a talk and more, by the title: the first that fits. */
const KINDS: [string, RegExp][] = [
  ["Byvandring", /byvandring/i],
  ["Omvisning", /omvisning|rundvisning|museumsbesøg|laboratoriebesøg/i],
  ["Film", /filmvisning|lørdagsfilm/i],
  ["Teater", /forestilling:/i],
];

const source: SourceDef = {
  name: "Københavns Folkeuniversitet",
  row: (e) => {
    const kind = KINDS.find(([, re]) => re.test(e.title))?.[0] ?? "Foredrag";
    return { categories: [kind], indoor: kind !== "Byvandring" };
  },
};
export default source;
