/**
 * An activity at Tanken, a bar and kiosk with one place in each city (Ahornsgade on Nørrebro, Graven in Aarhus), from its
 * own calendar: a pub quiz every Wednesday (TænkeTanken in Aarhus) and a run of 5 km from the door every Tuesday, with a
 * drink after it. Nobody signs up. The calendar holds weekly rules, which the CLI turns into dates; it names no price.
 * Collected: what the calendar lists for the city; not its place in Odense, its opening hours or its menu.
 */
import type { SourceDef } from "./source";

const source: SourceDef = {
  name: "Tanken",
  row: (e) => {
    const run = /(?<!\p{L})(?:run(?:ners)?(?!\p{L})|løb)/iu.test(e.title);
    return { categories: run ? ["Løb"] : /quiz/i.test(`${e.title} ${e.description ?? ""}`) ? ["Quiz"] : [], indoor: !run };
  },
};
export default source;
