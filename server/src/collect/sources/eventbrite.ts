/**
 * An event that Eventbrite's search lists in the city: a meetup, a chess or game night, a talk, a workshop, a singles evening, a party. One signs up or buys a ticket on its Eventbrite page; the search says only which are free, never a price.
 * Collected: the search's events at a place in the city. Left out: online events, guided tours, self-guided games for visitors, private bookings, test drives of a shop's products and listings set up on another clock than Copenhagen's (skills/eventbrite).
 */
import type { SourceDef } from "./source";

const source: SourceDef = {
  name: "Eventbrite",
  // Eventbrite refuses a burst of reads now and then
  rateLimits: true,
  row: (e) => {
    const categories: string[] = e.categories ?? [];
    return { categories, audience: categories.some((t) => /children|family|baby/i.test(t)) ? ["børn"] : [], indoor: null };
  },
};
export default source;
