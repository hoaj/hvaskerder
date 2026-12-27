/**
 * A special evening at Øst for Paradis, the cinema in Aarhus, from its own events page. `category` is the word on the
 * button, which says what the evening is, so it leads the description. The page names a price only when it is free.
 * Collected: an evening with something beside the film (a talk, the director, a drink), lectures, author talks, albums played in the dark, opera with a glass of wine and the free films for children; not a film or a preview alone, as most of Cinemateket's are.
 */
import { describe } from "../normalise";
import type { SourceDef } from "./source";

const KIND = (title: string): string =>
  /pitchblack playback/i.test(title) ? "Albumlytning" : /tænkepauser|foredrag|forfattertalk/i.test(title) ? "Foredrag" : /operakino/i.test(title) ? "Opera" : "Film";

const source: SourceDef = {
  name: "Øst for Paradis",
  keep: (e) => e.special,
  row: (e) => ({
    audience: /for børn|børnefilm|hele familien/i.test(`${e.title} ${e.category ?? ""} ${e.description ?? ""}`) ? ["børn"] : [], categories: [KIND(e.title)],
    extra: { ...describe(e.category ? `${e.category}:` : null, e.description), onSale: e.soldOut ? false : null, ...(e.cancelled ? { cancelled: true } : {}) },
  }),
};
export default source;
