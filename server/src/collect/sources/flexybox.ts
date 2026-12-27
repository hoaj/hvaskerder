/**
 * A session with a single ticket at Sauna House (Dunkerquegade, Nordhavn), from its schedule in the Flexybox booking system:
 * a saunagus of an hour (Relax, Hot, Energy, Herbal ritual), now and then a ritual or a stretch session in the sauna.
 * Members' classes and private events are left out by the CLI.
 * Collected: the public saunagus of Sauna House in Nordhavn and, from early 2027, at Aarhus Ø, booked on Flexybox.
 */
import type { SourceDef } from "./source";

const GUS = /gus(?:en)?(?!\p{L})/iu;

const source: SourceDef = {
  name: "Sauna House",
  row: (e) => ({ categories: GUS.test(e.title) ? ["Saunagus"] : ["Sauna"] }),
};
export default source;
