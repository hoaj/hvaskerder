/**
 * A talk, a visit, a concert, a shared supper, an IT café or a weekly walk of Ældre Sagen's local branches, from the
 * association's own calendar. Each is marked as for everyone, whatever their age and without being a member; the price is
 * the one for who is no member. One signs up for most, and just turns up to the walks and the IT cafés.
 * Collected: what a branch holds once, and the walks and IT cafés held every week; not what is for members only, a
 * season's classes and lecture series, the clubs' and members' meetings, or the coach trips.
 */
import type { SourceDef } from "./source";

const WALK = /(?<!\p{L})(?:gåtur\p{L}*|travetur\p{L}*|vandretur\p{L}*|stavgang\p{L}*|gå en tur)(?!\p{L})/iu;
/** The site's own words, where the map has another for it. */
const KINDS: Record<string, string[]> = { "Foredrag og møder": ["Foredrag"], Sang: ["Fællessang"], Andet: [] };

const source: SourceDef = {
  name: "Ældre Sagen",
  row: (e) => {
    const walk = WALK.test(e.title);
    if (e.category === "It") return { categories: [/workshop/i.test(e.title) ? "Workshop" : "IT-café"] };
    return { categories: walk ? ["Gåtur"] : KINDS[e.category] ?? (e.category ? [e.category] : []), indoor: !walk };
  },
};
export default source;
