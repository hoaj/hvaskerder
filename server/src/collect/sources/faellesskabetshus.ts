/**
 * An event at Fællesskabets Hus, the community house at Ringen in Nye, north of Aarhus, from its own calendar: yoga one may
 * drop in to, breathing and meditation, dance evenings, concerts, films for children.
 * Collected: the house's own calendar; not the church services held there, private hire or courses of several meetings.
 */
import type { SourceDef } from "./source";

/** What it is, by the title: the first that fits. */
const KINDS: [string, RegExp][] = [
  ["Yoga", /yoga/i],
  ["Meditation", /meditation|åndedræt|ceremoni/i],
  ["Koncert", /koncert/i],
  ["Dansefest", /dansefest/i],
  ["Film", /biograf|(?<!\p{L})film/iu],
  ["Fællesspisning", /fællesspisning/i],
  ["Foredrag", /foredrag/i],
];

const source: SourceDef = {
  name: "Fællesskabets Hus",
  venue: "Fællesskabets Hus",
  row: (e) => ({ categories: KINDS.filter(([, re]) => re.test(e.title)).map(([k]) => k).slice(0, 1), audience: /(?<!\p{L})(?:børn|familie\p{L}*)(?!\p{L})/iu.test(e.title) ? ["børn"] : [] }),
};
export default source;
