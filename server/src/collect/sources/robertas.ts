/**
 * An event at Roberta's Society, a hostel with a bar, a lobby and a small stage on Møllegade in Aarhus, from its own calendar.
 * Collected: the weekly quiz, karaoke, open mic and Friday DJ, concerts, workshops and big dinners. What the house offers on
 * most days of the week (breakfast, the games, Wine O'Clock, Mystery hour) is left out by the CLI.
 */
import type { SourceDef } from "./source";

/** Words in a title and the category they give. */
const CATEGORIES: [RegExp, string][] = [
  [/quiz/i, "Quiz"],
  [/karaoke/i, "Karaoke"],
  [/open mic|stand-?up|comedy/i, "Comedy"], // the house's open mic is for comedy
  [/(?<!\p{L})dj|beats/iu, "DJ"],
  [/koncert|jazz|live musik|cd-release/i, "Koncert"],
  [/workshop|croquis|keramik|strik|tegning/i, "Workshop"],
  [/bingo|banko/i, "Bingo"],
  [/fællesspisning|frokost/i, "Fællesspisning"],
];

const source: SourceDef = {
  name: "Roberta's Society",
  row: (e) => ({ categories: CATEGORIES.filter(([re]) => re.test(e.title)).map(([, c]) => c) }),
};
export default source;
