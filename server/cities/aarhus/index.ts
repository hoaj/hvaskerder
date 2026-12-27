import type { City } from "../city";
import areasSimple from "./areas-simple.geojson" with { type: "json" };
import border from "./border.geojson" with { type: "json" };
import areas from "./areas.geojson" with { type: "json" };
import facebookEvents from "./facebook-events.json";
import facebookPages from "./facebook-pages.json";
import map from "./map.json";
import places from "./places.json";
import sources from "./sources";

const NOTHING = { type: "FeatureCollection", features: [] };

/** The whole municipality as one area: the page has nothing to choose between. */
const AARHUS: City = {
  id: "aarhus",
  sources,
  facebookPages,
  facebookEvents,
  words: {
    da: { short: "aarhus", name: "Aarhus", at: "i Aarhus", around: "i Aarhus og omegn" },
    en: { short: "aarhus", name: "Aarhus", at: "in Aarhus", around: "in and around Aarhus" },
  },
  areas,
  areaOfPostcode: () => "aarhus",
  places,
  drawn: { areas: areasSimple, border, stations: NOTHING, lines: NOTHING },
  map,
  zooms: { phone: 9.7, desk: 9.8 },
  oldNames: [],
};
export default AARHUS;
