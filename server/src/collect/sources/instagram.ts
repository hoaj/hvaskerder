/**
 * An event a place or a guide announces on Instagram only, read by a model from the post's text and pictures: `url` is that post.
 * Collected: the posts of the accounts in skills/instagram/cli/src/lib/accounts.ts, chosen by hand; what the guide @cphevents lists at a place whose own programme is a source is left to that source.
 */
import { OWN_ACCOUNTS } from "../own-source";
import type { SourceDef } from "./source";

const source: SourceDef = {
  name: "Instagram",
  keep: (e) => !OWN_ACCOUNTS.has(e.account),
  row: () => ({ indoor: null }),
};
export default source;
