/**
 * A single lecture, or a day of them, at Folkeuniversitetet (fuau.dk): in Aarhus mostly at the university, in Copenhagen at Campus Emdrup and CBS. One signs up and pays for that one time, and anyone may. In March its festival Århundredets Festival fills Aarhus with talks, concerts, tastings and films.
 * Collected: what Folkeuniversitetet in Aarhus and Emdrup holds once; no courses of several meetings, no livestreams.
 */
import type { SourceDef } from "./source";

/** What is no lecture, by the title: the first that fits. */
const KINDS: [string, RegExp][] = [
  ["Byvandring", /byvandring|gå dig klog/i],
  ["Omvisning", /omvisning|rundvisning|museumsbesøg/i],
  ["Koncert", /koncert|jazz orchestra/i],
  ["Film", /^LUX-film/i],
];

const source: SourceDef = {
  name: "Folkeuniversitetet",
  row: (e) => {
    const kind = KINDS.find(([, re]) => re.test(e.title))?.[0] ?? "Foredrag";
    return { categories: [kind], indoor: kind !== "Byvandring" };
  },
};
export default source;
