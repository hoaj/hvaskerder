/**
 * Two kinds of row. A saunagus at DGI Byen, in Saunahuset of Vandkulturhuset by the Central Station, from its booking list on Halbooking: the regular 40, 60 and 80 minute classes and the themed saunagus events (the New Year saunagus). The price is the drop-in one and includes entry to Vandkulturhuset; no membership is needed (members pay 50 kr. less), and a class only for members is left out in the CLI. DGI Byen sets the age limit at 16.
 * And an event of DGI Byen's own calendar (the CLI gives it a `category`): Swim by Night, VandDisco, a talk, a yoga day, a children's camp, which is on its first day. Its age is the one its text says.
 * Collected: DGI Byen's saunagus, on Halbooking, and the other events of its own calendar; no courses, nothing only for members or a trade.
 */
import type { Audience } from "../types";
import type { SourceDef } from "./source";

const AUDIENCES: Audience[] = ["børn", "unge", "voksne"];

const source: SourceDef = {
  name: "DGI Byen",
  venue: "DGI Byen",
  row: (e) =>
    e.category
      ? {
          categories: [e.category], audience: AUDIENCES.filter((a) => (e.audience ?? []).some((g: string) => g.toLowerCase().includes(a))),
          // "Fra 70 kr." is the cheapest ticket, so the highest price is not known
          ...(/^fra /i.test(e.priceText ?? "") && { priceMax: null }),
        }
      : { ageFrom: 16, categories: /gus/i.test(e.title) ? ["Saunagus"] : [] },
};
export default source;
