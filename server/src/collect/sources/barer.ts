/**
 * Weekly nights at bars, each from the bar's own website. Copenhagen: the beer pong, music bingo, quiz, karaoke with a band
 * and live music of Proud Mary Pub by Rådhuspladsen, and the bar of Copenhagen Downtown Hostel, open to anyone. Aarhus:
 * quizzes, music bingo and karaoke at Den Gyldne Kro, Boulevarden, Café Guldhornene, Willi's and To Kolde by the river and
 * in Klostergade, the quiz and the 5 km run of Café Smagløs, PV's stand-up open mic, Kælder Bar's pool tournament and
 * Studenterbaren's quiz; and the concerts at Café Smagløs. The CLI gives a night only while its bar's page still states it,
 * and none on 24-26 December, New Year's Eve and New Year's Day. Some pages state no hour (Willi's): such a night is left out, as the website shows no event without one. Few state a price.
 */
import type { SourceDef } from "./source";

const source: SourceDef = {
  name: "Barer",
  keep: (e) => e.time != null,
  row: (e) => ({ categories: [e.category], indoor: e.category !== "Løb" }),
};
export default source;
