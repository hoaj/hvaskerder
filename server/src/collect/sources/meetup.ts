/**
 * An event that one of Meetup's groups holds in person in the city: a social run or a hike, a language café, a philosophy or book club, Toastmasters, a game, art or cocktail night. One RSVPs on its Meetup page; Meetup gives the place's point, the group's category and the event's topics.
 * Collected: Meetup's search of each day in the city. Left out: online events, private groups' events and events whose place is sent only to those who sign up (skills/meetup).
 * Price: Meetup's fee in DKK when there is one. «No Meetup fee» comes as the price's words, never as free: the analysis reads it as free unless the title or the text names a cost («paid: 10 kr», pay at the place).
 */
import type { SourceDef } from "./source";

const RUN = /(?<!\p{L})(?:run club|runners|social run|running|løbeklub|løb|jog)(?!\p{L})/iu;
const HIKE = /(?<!\p{L})(?:hike|hiking|vandretur|walk)(?!\p{L})/iu;

const source: SourceDef = {
  name: "Meetup",
  row: (e) => {
    const own: string[] = e.categories ?? [];
    const run = RUN.test(e.title) || own.includes("Running");
    const outdoors = run || HIKE.test(e.title) || own.includes("Hiking");
    return { categories: [...(run ? ["Løb"] : []), ...own], indoor: outdoors ? false : null };
  },
};
export default source;
