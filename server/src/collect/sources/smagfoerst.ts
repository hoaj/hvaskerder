/**
 * A tasting at Smag Først, a wine shop on Jægergårdsgade in Aarhus, from the products of its web shop: wine, Champagne,
 * port, rum, whisky and gin, blind tastings, and small Saturday afternoons (Inde i Varmen).
 * Collected: the shop's dated tastings. Its bottles, gift cards and private tastings have no date, and are left out by the CLI.
 */
import type { SourceDef } from "./source";

const source: SourceDef = {
  name: "Smag Først",
  row: () => ({ categories: ["Smagning"] }),
};
export default source;
