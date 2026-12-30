// The public Facebook groups whose posts are read for each city, chosen by hand: a club or a community that announces its events in its group only.
import type { CityId } from "../../../../cities";

export interface Group {
  /** The group's number, as in its address. */
  group: string;
  /** Its name, which the model is told. */
  name: string;
  /** Where its events are when a post names no other place. */
  venue?: string;
  address?: string;
  /** The map's kinds of all its events, when they are all of one (a running club's: Løb). */
  categories?: string[];
  outdoors?: true;
}

export const GROUPS: Partial<Record<CityId, readonly Group[]>> = {
  kbh: [
    // Sparta's Sunday run from Østerbro Stadion, free and without signing up (sparta.dk); a weekly post says the route and the start
    { group: "387962482617811", name: "Spartas Søndagsfællestræning", venue: "Østerbro Stadion", address: "Gunnar Nu Hansens Plads 7, 2100 København Ø", categories: ["Løb"], outdoors: true },
  ],
};
