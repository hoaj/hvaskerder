/**
 * An event in Aarhus from the municipality's event database, "Det sker i Aarhus", which some 500 organisers fill and AarhusGuiden and the Folkehuse show: communal dinners, bingo, song, talks, repair cafés, concerts, guided walks.
 * Collected: what starts on the day and is open to all; the CLI leaves out exhibitions and all else of more than a day, courses of several times and general meetings. Its API answers only a key of our own (`DETSKERIAARHUS_API_KEY`).
 */
import type { SourceDef } from "./source";

const KIDS = /^(?:for børn|børn|børnekultur\p{L}*|familie\p{L}*)$/iu;
/** Tags that say where, for whom or what it costs, not what it is. */
const NO_KIND = /^(?:\d{4} .*|aarhus.*|gratis|folkehus.*|senior.*|lokalcenter)$/i;
const OUTDOORS = /(?<!\p{L})(?:(?:by|natur|fugle|gå)?(?:vandring|tur)|shelter\p{L}*|naturdag|udendørs|bål\p{L}*)(?!\p{L})/iu;

const source: SourceDef = {
  name: "Det sker i Aarhus",
  row: (e) => ({
    audience: e.tags.some((t: string) => KIDS.test(t)) ? ["børn"] : [],
    categories: e.tags.filter((t: string) => !KIDS.test(t) && !NO_KIND.test(t)),
    indoor: OUTDOORS.test(e.title) ? null : true,
  }),
};
export default source;
