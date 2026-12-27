/**
 * An evening or a day at Øsal Ling, a Buddhist centre at Fredensgade in Aarhus: silent meditation every Monday, the open
 * temple and book café on Fridays, talks and days of teaching. All are welcome, and nobody signs up. The programme is a PDF
 * of a half-year with the day, the hours and the name alone; only the Monday's price is on a page.
 * Collected: what the programme lists; not the religious festivals (Losar, Vesak), the general meeting, or Recovery Dharma,
 * a fellowship for people recovering from an addiction.
 */
import type { SourceDef } from "./source";

const source: SourceDef = {
  name: "Øsal Ling",
  venue: "Øsal Ling",
  row: (e) => ({ categories: /meditation|stilledag/i.test(e.title) ? ["Meditation"] : /undervis|(?<!\p{L})(?:om|m\.) /iu.test(e.title) ? ["Foredrag"] : [] }),
};
export default source;
