/**
 * An event a club or a community announces in its public Facebook group only, read by a model from the post's text: `url` is that post.
 * Collected: the posts of the groups in skills/fbgroups/cli/src/lib/groups.ts, chosen by hand (in Copenhagen Sparta's free Sunday run); a report of a run that has been gives none.
 * A group's events are all of the kinds it is listed with (Sparta's: Løb, outdoors).
 */
import type { SourceDef } from "./source";

const source: SourceDef = {
  name: "Facebook-gruppe",
  row: (e) => ({ categories: e.categories ?? [], indoor: e.outdoors ? false : null }),
};
export default source;
