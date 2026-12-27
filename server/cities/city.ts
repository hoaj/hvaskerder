/**
 * What the website has for one city: its sources, its Facebook pages, its map and its words. All that is the same in every
 * city (the page, its design, its pages for search engines, the collector) is in web/ and src/ and names no city. What a city
 * is (name, postcodes, centre) is in skills/cities.ts, which the CLIs read too: a CLI that covers several cities is asked
 * with `--city`.
 */
import type { CityId } from "../../skills/cities";
import type { SourceDef } from "../src/collect/sources/source";
import type { Source } from "../src/collect/types";
import type { CityWords, Lang } from "../web/i18n";
import type { Box } from "../web/view";

/** How much further than its box a phone's map may go, west and east, south and north: its map is a strip over the sheet, and the city fits under its buttons only so (web/view.ts). The tiles cover it (scripts/make-map.ts). */
export const PHONE_MARGIN = { lng: 0.2, lat: 0.08 };

/** `venue` and `address` as the map finds a place by them. */
export interface FacebookEvent {
  id: string;
  title: string;
  date: string;
  time: string;
  venue: string;
  address: string;
}

export interface City {
  id: CityId;
  /** Who leads an event first. */
  sources: Partial<Record<Source, SourceDef>>;
  /** The Facebook pages whose events its map shows, chosen by hand: their names in the address. */
  facebookPages: string[];
  /** Single Facebook events of hosts not followed, found by the find-missing-events skill; only what its page does not say. */
  facebookEvents: FacebookEvent[];
  words: Record<Lang, CityWords>;
  /** Its parts, which the page filters by, or the whole city as one: then there is nothing to choose. The full boundaries: an event outside them is not on the map. */
  areas: GeoJson;
  /** The area of a postcode, for a place with an address and no point; null where a postcode is several. */
  areaOfPostcode: (postcode: string) => string | null;
  /** Houses the geocoders do not know or get wrong, and the fixed venues. Checked by hand. */
  places: PlaceEntry[];
  /** What is drawn over the map: `areas` simplified, their border over land (scripts/make-border.ts), the stations, and the lines between them. */
  drawn: { areas: GeoJson; border: GeoJson; stations: GeoJson; lines: GeoJson };
  /**
   * Where the map may be moved, `box`: west, south, east, north. It has a margin around the areas that fills a 1400x900
   * screen, both when it shows them all and centred anywhere in them from zoom 14: Svendborg's is 2.4 times as wide as its
   * areas and 1.6 times as high. A phone may go PHONE_MARGIN further, and there are tiles for that too. The rest is written
   * by scripts/make-map.ts: the release that has the tiles and fonts, and the tiles' file in it.
   */
  map: { box: number[]; tag: string; sha256: string; tiles: string };
  /** The zoom each picture of the map is made at (scripts/make-pictures.ts), near the one its screens open at. */
  zooms: { phone: number; desk: number };
  /** Names the tiles have that nobody uses any more. */
  oldNames: string[];
  /** Where the map opens, when that is not all of its areas. */
  frame?: Box;
}

export interface PlaceEntry {
  key: string;
  /** Only for this source's rows: a name that another house has too. */
  source?: string;
  name?: string;
  lat?: number;
  lng?: number;
  /** Instead of a point: why it has none (several branches, no fixed place, no address to be found). */
  none?: string;
}

export interface GeoJson {
  type: string;
  features: { type: string; properties: any; geometry: any }[];
}
