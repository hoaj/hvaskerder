/**
 * A home match of BC Copenhagen, Svendborg Rabbits, Bakken Bears or Bears Academy (Aarhus) in Basketligaen, the top men's league, from the league's own programme: the CLI has already left out the ones moved out of town. The price is not given; the club's ticket shop, where it has one, is the link.
 * Collected: home matches of BC Copenhagen, Svendborg Rabbits, Bakken Bears and Bears Academy, play-offs included.
 */
import type { SourceDef } from "./source";

const source: SourceDef = {
  name: "Basketligaen",
  row: (e) => ({ categories: ["Basketball"], url: e.ticketUrl ?? e.url ?? null }),
};
export default source;
