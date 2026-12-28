import { z } from "zod";
import { CITIES, citiesOf, CITY_HELP, inCity, type CityId } from "../../../../cities";
import { search, type Event } from "../lib/eventbrite";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import { stateDir } from "../runtime/session";
import site from "../site";

/**
 * Each city's place in Eventbrite's search. Svendborg is left out on purpose: Eventbrite's search for it gives no event in
 * Svendborg, only ones in Copenhagen and northern Germany.
 */
export const PLACES = { kbh: "denmark--copenhagen", aarhus: "denmark--aarhus" } as const satisfies Partial<Record<CityId, string>>;
/** Between two searches, to be gentle with Eventbrite. */
export const PAUSE = { ms: 1000 };

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine((s) => !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().min(1),
  time: z.string().nullable(),
  endTime: z.string().nullable(),
  venue: z.string().nullable(),
  address: z.string().nullable(),
  point: z.object({ lat: z.number(), lng: z.number() }).nullable(),
  area: z.string().min(1),
  priceText: z.null(),
  priceDKK: z.null(),
  free: z.literal(true).nullable(),
  soldOut: z.null(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  ticketUrl: z.string().min(1),
  description: z.string().nullable(),
  categories: z.array(z.string()),
  organizerId: z.string().nullable(),
});

/** What Eventbrite lists that is no event open to everyone. */
function leftOut({ name, tags }: Event): boolean {
  // a guided tour sold to visitors (Eventbrite's format)
  if (tags.includes("Tour")) return true;
  // a self-guided game for visitors, on any day they like
  if (tags.includes("Travel & Outdoor") && /scavenger|escape game|treasure hunt|skattejagt/i.test(name)) return true;
  // a private booking
  if (/(?<!\p{L})privat(?:e)?(?!\p{L})/iu.test(name)) return true;
  // a shop lending a product to one customer at a time
  return /test[- ]?drive|prøvetur/i.test(name);
}

/** The clock's offset from UTC in a time zone at a local time, e.g. "GMT+01:00"; null for an unknown zone. */
function offsetAt(zone: string, local: string): string | null {
  try {
    const f = new Intl.DateTimeFormat("en", { timeZone: zone, timeZoneName: "longOffset" });
    return f.formatToParts(new Date(`${local.slice(0, 16)}:00Z`)).find((p) => p.type === "timeZoneName")?.value ?? null;
  } catch {
    return null;
  }
}

/**
 * Set up in a time zone whose clock differs from Copenhagen's (a listing made from London for «Strøget», every day): its
 * clock time is not the one in the city, and such a listing was no event in the city. Budapest's clock is the same: kept.
 */
const otherClock = ({ timezone, start }: Event): boolean =>
  timezone !== null && timezone !== "Europe/Copenhagen" && offsetAt(timezone, start) !== offsetAt("Europe/Copenhagen", start);

/** Online, also when only the address says so («Online Event, 8000 Aarhus» on an event not marked online). */
const isOnline = (e: Event): boolean => e.online || /^online event\b/i.test(e.venue?.address ?? "");

/** The postcode in the address decides; without one, the town. */
function isIn(city: CityId, venue: NonNullable<Event["venue"]>): boolean {
  const towns: readonly string[] = CITIES[city].towns;
  return inCity(city, /\b(\d{4})\b/.exec(venue.address ?? "")?.[1]) ?? towns.includes(venue.city ?? "");
}

/** A night may end the next morning; an end a day or more away is not the showing's. */
function endTimeOf({ start, end }: Event): string | null {
  const ms = Date.parse(`${end?.slice(0, 16)}Z`) - Date.parse(`${start.slice(0, 16)}Z`);
  return end && ms > 0 && ms < 24 * 3600_000 ? end.slice(11, 16) : null;
}

function rowOf(e: Event, city: CityId, free: Set<string>): z.output<typeof row> {
  const { lat, lng, name, address } = e.venue!;
  return {
    id: e.id, title: e.name, date: e.start.slice(0, 10), time: e.start.slice(11, 16) || null, endTime: endTimeOf(e),
    venue: name, address, point: lat !== null && lng !== null ? { lat, lng } : null, area: city,
    // the search gives no price; it only says which events are free when asked for those
    priceText: null, priceDKK: null, free: free.has(e.id) ? true : null, soldOut: null, cancelled: e.cancelled === true,
    url: e.url, ticketUrl: e.url, description: e.summary, categories: e.tags, organizerId: e.organizerId,
  };
}

export default defineCommand({
  name: "event list",
  summary:
    "Events that Eventbrite's search lists in Copenhagen or Aarhus on a day or period, soonest first: meetups, talks, workshops, games, parties and more, each with date, start, end, place, whether it is free (no prices) and a link to its page. Online events, guided tours, self-guided games, private bookings and test drives are left out",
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
    const period = ["--place", PLACES[args.city as keyof typeof PLACES], "--from", from, "--to", to];
    // Eventbrite drops an event once it has started
    let complete = !(from <= now && now <= to);

    let asked = 0;
    /** Every page of one search. Only the very first search of the run may fail it: after that, what was read is returned. */
    const pages = async (extra: string[]) => {
      const events: Event[] = [];
      for (let page = 1, pageCount = 1; page <= pageCount; page++) {
        if (asked++) await Bun.sleep(PAUSE.ms);
        try {
          const answer = await search([...period, ...extra, "--page", String(page)], home, process.env);
          pageCount = answer.pageCount;
          events.push(...answer.events);
        } catch (e) {
          if (asked === 1 || !(e instanceof Failure)) throw e;
          note(`page ${page}${extra.length ? " of the free events" : ""} could not be read: ${e.message}`);
          complete = false;
          break;
        }
      }
      return events;
    };
    const found = await pages([]);
    const free = new Set((await pages(["--free"])).map((e) => e.id));

    // an event can move to the next page between two reads
    const events = [...new Map(found.map((e) => [e.id, e])).values()]
      .filter((e) => !isOnline(e) && e.venue && isIn(args.city, e.venue) && (args.includeCancelled || e.cancelled !== true) && !leftOut(e) && !otherClock(e))
      .map((e) => rowOf(e, args.city, free))
      .filter((r) => r.date >= from && r.date <= to)
      .sort((a, b) => `${a.date} ${a.time ?? "99:99"} ${a.title}`.localeCompare(`${b.date} ${b.time ?? "99:99"} ${b.title}`));
    return { complete: complete && events.length <= args.limit, events: events.slice(0, args.limit) };
  },
});
