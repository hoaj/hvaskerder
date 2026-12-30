/**
 * A race in the city from race result's event calendar (my.raceresult.com), the timer behind many Danish runs, trail runs and rides: one row per race, at its first start, with each distance and its start in the text, the entry fee one can sign up at now and the registration page as the link; out of doors when it is a run, a walk or a ride.
 * Collected: the races in the city's box that race result times, from its list (robots.txt disallows it; the maintainer chose to read it, 2026-12-30), each event's page and its registration form. Left out: races outside the city's postcodes, the organisers' test events, and a race on the days after its first.
 */
import type { SourceDef } from "./source";

const OUTDOORS = new Set(["Løb", "Gang", "Cykling"]);

const source: SourceDef = {
  name: "race result",
  row: (e) => {
    const categories: string[] = e.categories ?? [];
    return { categories, indoor: categories.some((c) => OUTDOORS.has(c)) ? false : null };
  },
};
export default source;
