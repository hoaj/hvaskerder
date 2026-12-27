/**
 * A film showing at Gloria Biograf, the small art-house cinema on Rådhuspladsen, from its full programme: films, opera and theatre recordings, special events, months ahead. No price on the page.
 * Collected: the film showings of Gloria Biograf.
 */
import type { SourceDef } from "./source";

const source: SourceDef = {
  name: "Gloria Biograf",
  venue: "Gloria Biograf",
  row: () => ({ categories: ["Film"] }),
};
export default source;
