/**
 * An event Polomaps picks in Copenhagen from a venue's Instagram post: `url` is that post (or the account), never polomaps.com. No price; the point is the venue's, from Polomaps' guide.
 * Collected: events from the Instagram feeds of the places in its guide; its 19:00 is a guess and shown as no start; an event with no start is left out unless its title or text names an hour the analysis can read (an end, «until 00:30», is none); places whose own programme is a source are left to it.
 */
import { OWN_ACCOUNTS } from "../own-source";
import { namesStart } from "../normalise";
import type { SourceDef } from "./source";

const source: SourceDef = {
  name: "Polomaps",
  keep: (e) => (e.time != null || namesStart(`${e.title} ${e.description ?? ""}`)) && !OWN_ACCOUNTS.has(e.account),
  // Polomaps' "other" and "special" say nothing
  row: (e) => ({ categories: (e.categories ?? []).filter((c: string) => c !== "other" && c !== "special"), indoor: null }),
};
export default source;
