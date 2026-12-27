/**
 * A home match of ASV Elite (Aarhus, men and women) or Amager Volley (Copenhagen, men) in Volleyligaen, the top league, from the league's own programme; the hall is the match's own. The league gives no price.
 * Collected: home matches in the city, play-offs included; not a match whose day is not set, one moved out of town, or the lower divisions.
 */
import type { SourceDef } from "./source";

const source: SourceDef = {
  name: "Volleyligaen",
  row: () => ({ categories: ["Volleyball"] }),
};
export default source;
