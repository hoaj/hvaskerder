/**
 * A film showing at Grand Teatret, the art-house cinema by the City Hall Square, from the programme on its front page, about ten days ahead; a showing for the cinema's friends only is left out in the CLI. No price on the page.
 * Collected: the film showings of Grand Teatret.
 */
import type { SourceDef } from "./source";

const source: SourceDef = {
  name: "Grand Teatret",
  venue: "Grand Teatret",
  row: () => ({ categories: ["Film"] }),
};
export default source;
