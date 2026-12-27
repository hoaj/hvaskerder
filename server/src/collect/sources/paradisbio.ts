/**
 * Two cinemas on the same ticket system, read by one skill: Øst for Paradis in Aarhus and Park Bio on Østerbro in
 * Copenhagen. `category` is the word on the button, which says what the evening is, so it leads the description. The page
 * names a price only when it is free or a special one («Kun 40 kr.»).
 * Collected in Aarhus: a special evening from Øst for Paradis's own events page, with something beside the film (a talk, the director, a drink), lectures, author talks, albums played in the dark, opera with a glass of wine and the free films for children; not a film or a preview alone, as most of Cinemateket's are.
 * Collected in Copenhagen: every showing of Park Bio's programme that anyone can buy a ticket to; the CLI leaves out the schools' and the members' own.
 */
import { describe } from "../normalise";
import type { SourceDef } from "./source";

const KIND = (title: string): string =>
  /pitchblack playback/i.test(title) ? "Albumlytning" : /tænkepauser|foredrag|forfattertalk/i.test(title) ? "Foredrag" : /operakino/i.test(title) ? "Opera" : "Film";

const source: SourceDef = {
  name: { kbh: "Park Bio", aarhus: "Øst for Paradis" },
  keep: (e) => e.area === "kbh" || e.special,
  row: (e) => ({
    // Park Bio's own filter: "Børnefilm", "Børnebiffen (3-6 år)"
    audience: /børn/i.test(e.group ?? "") || /for børn|børnefilm|hele familien/i.test(`${e.title} ${e.category ?? ""} ${e.description ?? ""}`) ? ["børn"] : [], categories: [KIND(e.title)],
    extra: { ...describe(e.category && e.description ? `${e.category}:` : e.category, e.description), onSale: e.soldOut ? false : null, ...(e.cancelled ? { cancelled: true } : {}) },
  }),
};
export default source;
