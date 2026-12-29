/** The city the page is for, as the server wrote it into the page (src/site.ts): the page's own code names no city. */
import type { CityWords, Lang } from "./i18n";
import type { Box } from "./view";

export interface CityPage {
  id: string;
  /** Every city there is a page for, itself too: its name, and its page. */
  cities: { id: string; name: Record<Lang, string>; url: string }[];
  words: Record<Lang, CityWords>;
  /** Its parts, in the order the page lists them; none when there is nothing to choose. */
  areas: { id: string; name: string; frame: Box }[];
  /** Where its map opens. */
  frame: Box;
  /** Where the map may be moved: west, south, east, north. A phone's may go PHONE_MARGIN (cities/city.ts) further, where there are tiles too. */
  box: Box;
  /** The map's files: the folder of the fonts and the tiles, and what is drawn over them: `border` is the areas' over land (scripts/make-border.ts). */
  map: { root: string; tiles: string; areas: string; stations: string; lines: string; border: string };
  /** The map before it is live, and the zoom it is made at (picture.ts). */
  pictures: Record<"phone" | "desk", { zoom: number; light: string; dark: string }>;
  /** Names the tiles have that nobody uses any more. */
  oldNames: string[];
}
/** Keeps the city the visitor chose for every address of hvaskerder.dk: the bare domain sends them on to it (src/app.ts). */
export const cityCookie = (id: string): string => `city=${id}; Domain=hvaskerder.dk; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
export const city: CityPage = JSON.parse(document.getElementById("city")!.textContent!);
