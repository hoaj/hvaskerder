/** Which rows the website is about (hoaj/hvaskerder#70): the two municipalities, and not what only KultuNaut lists beside events. */
import type { Row } from "./showings";

/** KultuNaut's own genre names (`kultunaut genre list`). Matches and tournaments, which people watch, are in scope. */
const OUT = new Set([
  // sports training: the site's "Motion"
  "Motion", "Bordtennis", "Løbetræning/Jogging", "Ketchersport", "Cykeltur", "Fodboldtræning", "Gymnastik/Aerobic", "Yoga", "Håndboldtræning",
  "Skøjteløb", "Kampsporttræning", "Ridning", "Svømmetræning", "Sejlads/Roning", "Powerwalk/Stavgang", "Danseundervisning", "Fitness/Styrketræning",
  "Skate/Rulleskøjte", "Skydning", "Andet boldspil", "Andet motionstilbud",
  // courses
  "Undervisning",
  // church services
  "Gudstjeneste", "Online gudstjeneste",
  // cinema: the site's "Film"
  "Film", "Komedie/Romantik", "Dokumentar", "Action/Drama", "Tegnefilm/Animation", "Science Fiction", "Thriller/Gyser", "Familiefilm", "Andre Film",
]);

/** FFI's event types that are church services ("Service", "Sunday service"), out like KultuNaut's "Gudstjeneste"; its other events stay. */
const FFI_SERVICE = /(?<!\p{L})(?:services?|gudstjenester?|mass(?:es)?|messe)(?!\p{L})/iu;

/** Training and courses filed under another genre. "Hold 2" is a class; "Hold dig skarp" is a talk. */
const CLASS = /(?<!\p{L})(?:kursus|weekendkursus|forløb|sæsonkort|medlemskab|tilmelding|u\d{1,2}(?![\p{L}\d])|årgang|hold(?=\s*(?:\d|\(|$|[a-d](?!\p{L})|for\s))|holdet|træning|trin \d|ugentlig)/iu;

/** A training is judged by who may go, not by its word: the analysis leaves out one only for members, or a course of several meetings. The maintainer's call, 2026-12-30. */
export const inScope = (row: Pick<Row, "source" | "title" | "categories" | "area">): boolean =>
  row.area !== "outside" &&
  (row.source !== "kultunaut" || !(row.categories.some((c) => OUT.has(c)) || CLASS.test(row.title))) &&
  (row.source !== "ffi" || !row.categories.some((c) => FFI_SERVICE.test(c)));
