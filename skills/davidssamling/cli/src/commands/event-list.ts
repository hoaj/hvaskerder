import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import listEvents from "../operations/listEvents";
import listTimes from "../operations/listTimes";
import { booked, COMPANY, isRealDate, matches, toRow, type Time } from "../lib/events";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

const row = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  type: z.string().min(1),
  date: z.string().min(1),
  time: z.string().min(1),
  endTime: z.string().nullable(),
  venue: z.string().min(1),
  address: z.string().min(1),
  area: z.string().min(1),
  priceDKK: z.literal(0).nullable(),
  free: z.literal(true).nullable(),
  priceText: z.string().nullable(),
  soldOut: z.literal(true).nullable(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  ticketUrl: z.string().nullable(),
  description: z.string().nullable(),
});

export default defineCommand({
  name: "event list",
  summary:
    "What Davids Samling, the museum of Islamic art at Kongens Have in Copenhagen, holds on a day or period, soonest first: the free guided tours on Wednesday evenings and at weekends, some of them in English, and the talks, films and concerts of Davids Bazar, each date a row with its start and text; no exhibitions",
  args: z.object({
    from: isoDate.optional().describe("first date an event is on, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date an event is on, YYYY-MM-DD (default: the same as --from)"),
    query: z.string().optional().describe("words that must all be in the title, the kind or the text (any case, accents ignored)"),
    includeCancelled: z.boolean().default(false).describe("also events the site marks as cancelled"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most events to return (default 40)"),
  }),
  uses: [listEvents, listTimes],
  output: z.object({ source: z.string().min(1), events: z.array(row), total: z.number(), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call, note }) => {
    const now = today();
    const from = args.from ?? now;
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");
    const { events, contact } = await call(listEvents, {});
    const rows = events.map((e) => toRow(e, contact));
    const unreadable = rows.filter((r) => r === null).length;
    const found = rows
      .filter((r) => r !== null)
      .filter((r) => r.date >= from && r.date <= to && (args.includeCancelled || !r.cancelled) && matches(r, args.query))
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    let times: Time[] = [];
    try {
      if (found.length > 0) times = await call(listTimes, { id: COMPANY, from, to });
    } catch (e) {
      // The calendar stands without it: the rows then lack their end, and whether they are full is unknown. `check` reads it too.
      if (!(e instanceof Failure)) throw e;
      note(`the booking system: ${e.message}`);
    }
    return {
      source: "Davids Samling (davidmus.dk)",
      events: found.slice(0, args.limit).map((r) => booked(r, times)),
      total: found.length,
      // The calendar drops what is over, so today's may be gone; an empty one is no programme.
      complete: from > now && unreadable === 0 && events.length > 0 && found.length <= args.limit,
      unreadable,
    };
  },
});
