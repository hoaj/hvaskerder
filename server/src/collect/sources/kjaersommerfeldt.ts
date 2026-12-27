/**
 * A tasting at the wine shop Kjær & Sommerfeldt (Gl. Mønt in Copenhagen, Skovvejen in Aarhus), from its list of tastings in
 * the city: Champagne, Burgundy, a beginners' evening (Grundskole i vin), and its yearly wine festival elsewhere in town.
 * Its wine courses over several days (WSET) are left out by the CLI.
 * Collected: the shop's tastings, one evening or afternoon each.
 */
import type { SourceDef } from "./source";

const source: SourceDef = {
  name: "Kjær & Sommerfeldt",
  row: () => ({ categories: ["Vinsmagning"] }),
};
export default source;
