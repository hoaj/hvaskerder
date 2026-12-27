/**
 * A session with a single ticket at the sauna ship Havgus (Holmen), or in Aarhus at Surf Agency (Aarhus Lystbådehavn), from
 * their calendars in the BookSpot booking system: mostly a saunagus led by a gus master, now and then a ceremony, a New
 * Year's wellness or a run with sauna after it. Private events, hire, courses and plain sauna time are left out by the CLI. Havgus' calendar drops a session once it is sold out, and so does the map.
 * Collected: the public saunagus of Havgus, and in Aarhus the public saunagus and other events of Surf Agency, booked on BookSpot.
 */
import type { SourceDef } from "./source";

const GUS = /gus(?:en)?(?!\p{L})/iu;

const source: SourceDef = {
  name: "BookSpot",
  row: (e) => {
    const run = /(?<!\p{L})run(?!\p{L})/iu.test(e.title);
    // A full moon ceremony is a gus by its text alone.
    const gus = GUS.test(`${e.title} ${e.description ?? ""}`);
    return { categories: run ? ["Løb", "Sauna"] : gus ? ["Saunagus"] : ["Sauna"], indoor: !run };
  },
};
export default source;
