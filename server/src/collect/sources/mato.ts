/**
 * An event MATO (ma.to) collects in Copenhagen from a venue's or organiser's Instagram post: `url` is that post (or the account), never ma.to. Categories are MATO's own words.
 * Collected: events MATO collects from Instagram posts: every link goes to the post, never to ma.to; places whose own programme is a source are left to it (of DGI Byen the saunagus, of Tivoli the fireworks); an event MATO has no start for is left out, as MATO's guess is mostly wrong and the post seldom says.
 */
import { OWN_ACCOUNTS, OWN_VENUE } from "../own-source";
import type { Raw, SourceDef } from "./source";

const MATO_INDOOR = new Set(["Film", "Performing Arts", "Comedy", "Talks", "Workshops"]);

/** Accounts that post no events, only offers and greetings. */
const NO_EVENTS = new Set(["torvehallernekbh"]);

/** DGI Byen's own source holds its saunagus only: the rest of what it posts is nowhere else. */
const dgiSauna = (e: Raw): boolean => e.account === "dgibyen" && /saunagus/i.test(e.title);

/** Likewise Tivoli's: its programme has the fireworks, not the concerts. */
const tivoliFireworks = (e: Raw): boolean => /^tivoli$/i.test(e.venue) && /fireworks|fyrværkeri/i.test(e.title);

/** MATO's start is only a guess when the post gives none (right 2 of 7 times, measured 2026-12-29): such a row is left out rather than shown as all day. */
const hasStart = (e: Raw): boolean => e.time != null;

const source: SourceDef = {
  name: "MATO",
  perDate: true,
  keep: (e) => hasStart(e) && !OWN_ACCOUNTS.has(e.account) && !NO_EVENTS.has(e.account) && !OWN_VENUE.test(e.venue) && !dgiSauna(e) && !tivoliFireworks(e),
  row: (e) => {
    const categories: string[] = e.categories ?? [];
    return { audience: categories.includes("Kids") ? ["børn"] : [], categories, indoor: categories.some((c) => MATO_INDOOR.has(c)) ? true : null };
  },
};
export default source;
