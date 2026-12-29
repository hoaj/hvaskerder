import { z } from "zod";
import { CITIES, citiesOf, CITY_HELP, inCity, type CityId } from "../../../../cities";
import { search, type Event } from "../lib/meetup";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import { stateDir } from "../runtime/session";
import site from "../site";

/**
 * Each city's name in Meetup's search, in Denmark. Svendborg is left out on purpose: Meetup lists no event there.
 */
export const PLACES = { kbh: "Copenhagen", aarhus: "Aarhus" } as const satisfies Partial<Record<CityId, string>>;
/** The price's words when Meetup takes no fee: a hint for the website's analysis, which reads the text for a price. */
export const NO_FEE = "No Meetup fee";
/** Between two searches, to be gentle with Meetup. */
export const PAUSE = { ms: 1000 };

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine((s) => !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().min(1),
  time: z.string(),
  endTime: z.string().nullable(),
  venue: z.string().nullable(),
  address: z.string().nullable(),
  point: z.object({ lat: z.number(), lng: z.number() }),
  area: z.string().min(1),
  priceText: z.literal(NO_FEE).nullable(),
  priceDKK: z.number().nullable(),
  free: z.null(),
  soldOut: z.literal(true).nullable(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  ticketUrl: z.string().min(1),
  description: z.string().nullable(),
  categories: z.array(z.string()),
  group: z.string().nullable(),
});

/** Every date from one to the other, both in. */
function daysOf(from: string, to: string): string[] {
  const days: string[] = [];
  for (let t = Date.parse(`${from}T12:00:00Z`); new Date(t).toISOString().slice(0, 10) <= to; t += 86_400_000) days.push(new Date(t).toISOString().slice(0, 10));
  return days;
}

/** A UTC time as Copenhagen's date and clock: ["2027-01-07", "17:45"]. */
function local(utc: string): [string, string] {
  const s = new Date(utc).toLocaleString("sv-SE", { timeZone: "Europe/Copenhagen", hour12: false });
  return [s.slice(0, 10), s.slice(11, 16)];
}

/** The postcode decides (Meetup's own field holds placeholders such as «meetup1», so the address's too); without one, the town. */
function isIn(city: CityId, venue: NonNullable<Event["venue"]>): boolean {
  const code = /^\d{4}$/.test(venue.postalCode ?? "") ? venue.postalCode : /\b(\d{4})\b/.exec(venue.fullAddress ?? "")?.[1];
  const towns: readonly string[] = CITIES[city].towns;
  // «København V», «Copenhagen K», «Århus C»: the town without its district letter
  return inCity(city, code) ?? towns.includes((venue.city ?? "").replace(/\s+(K|V|Ø|N|S|NV|SV|C|J)\.?$/, ""));
}

/** What Meetup lists that is no event at a place in the city, open to everyone. */
const leftOut = (e: Event): boolean =>
  e.locationType === "online" ||
  // a private group's events are for its members
  e.group?.isPrivate === true ||
  // a place sent only to those who sign up («Session details sent by email», «address shared by email after booking»)
  /^https?:\/\//.test(e.venue?.fullAddress ?? "") ||
  /e-?mail|after (?:booking|rsvp|signing up)/i.test(`${e.venue?.name ?? ""} ${e.venue?.fullAddress ?? ""}`);

/** A night may end the next morning; an end a day or more away is not the event's. */
function endTimeOf({ startUtc, endUtc }: Event): string | null {
  const ms = Date.parse(endUtc ?? "") - Date.parse(startUtc);
  return endUtc && ms > 0 && ms < 24 * 3600_000 ? local(endUtc)[1] : null;
}

function rowOf(e: Event, city: CityId): z.output<typeof row> {
  const { name, fullAddress, latitude, longitude } = e.venue!;
  const [date, time] = local(e.startUtc);
  const full = e.rsvpsClosed === true || (e.capacity !== null && e.capacity > 0 && (e.guestCount ?? 0) >= e.capacity);
  return {
    id: e.id, title: e.name.trim(), date, time, endTime: endTimeOf(e), venue: name, address: fullAddress?.replace(/,\s*Denmark$/, "") ?? null,
    point: { lat: latitude!, lng: longitude! }, area: city,
    // Meetup's fee only; some pay at the place, so «no fee» is a hint, never free: a price in the text comes first
    priceText: e.isFree === true ? NO_FEE : null, priceDKK: e.currency === "DKK" && e.priceMin ? e.priceMin : null, free: null,
    soldOut: full ? true : null, cancelled: e.status === "cancelled",
    url: e.url, ticketUrl: e.url, description: e.description, categories: [...(e.group?.category ? [e.group.category] : []), ...e.topics], group: e.group?.name ?? null,
  };
}

export default defineCommand({
  name: "event list",
  summary:
    "Events that Meetup's groups hold in person in Copenhagen or Aarhus on a day or period, soonest first: social runs, hikes, language cafés, talks, philosophy and book clubs, games, art nights and more, each with date, start, end, place, the group and a link to sign up. Online events, private groups' events and those whose place is sent only to those who sign up are left out",
  args: z.object({
    from: isoDate.optional().describe("first date, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date, YYYY-MM-DD (default: the same as --from)"),
    includeCancelled: z.boolean().default(false).describe("also events that are cancelled"),
    city: z.enum(citiesOf(PLACES)).default("kbh").describe(CITY_HELP),
    limit: z.coerce.number().int().min(1).max(300).default(300).describe("most events to return (default 300)"),
  }),
  uses: [],
  output: z.object({ events: z.array(row), complete: z.boolean() }),
  run: async (args, { note }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");
    const home = stateDir(site, process.env);
    const place = ["--city", PLACES[args.city as keyof typeof PLACES], "--country", "dk", "--type", "physical", "--sort", "date"];
    // Meetup drops an event once it has started
    let complete = !(from <= now && now <= to);

    // One search a day: a search of two weeks ends at about 46 events with no next page, and leaves out some that a
    // search of their own day lists.
    const found: Event[] = [];
    let asked = 0;
    days: for (const day of daysOf(from, to)) {
      for (let cursor: string | null = null, first = true; first || cursor; first = false) {
        if (asked++) await Bun.sleep(PAUSE.ms);
        try {
          const answer = await search([...place, "--from", day, "--to", day, ...(cursor ? ["--cursor", cursor] : [])], home, process.env);
          found.push(...answer.events);
          cursor = answer.nextCursor;
        } catch (e) {
          // only the first search may fail the run: after that, what was read is returned
          if (asked === 1 || !(e instanceof Failure)) throw e;
          note(`${day} could not be read: ${e.message}`);
          complete = false;
          break days;
        }
      }
    }

    // an event can move to the next page between two reads
    const events = [...new Map(found.map((e) => [e.id, e])).values()]
      .filter((e) => e.venue?.latitude != null && e.venue.longitude != null && isIn(args.city, e.venue) && !leftOut(e) && (args.includeCancelled || e.status !== "cancelled"))
      .map((e) => rowOf(e, args.city))
      .filter((r) => r.date >= from && r.date <= to)
      .sort((a, b) => `${a.date} ${a.time} ${a.title}`.localeCompare(`${b.date} ${b.time} ${b.title}`));
    return { complete: complete && events.length <= args.limit, events: events.slice(0, args.limit) };
  },
});
