/**
 * A free open mic with stand-up at Alberts, a cellar bar on Store Torv in Aarhus, from its stand-up page: in Danish Monday to
 * Thursday, in English on Sundays. The shows inside a break, which the page lists all the same, are left out by the CLI.
 */
import type { SourceDef } from "./source";

const source: SourceDef = {
  name: "Alberts",
  // the page ends before the last of the 14 days, so a visit asks a few shorter periods after each other
  crawlDelayMs: 1_000,
  row: () => ({ categories: ["Comedy"] }),
};
export default source;
