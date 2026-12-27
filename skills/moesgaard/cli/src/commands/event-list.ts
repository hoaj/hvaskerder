import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import listEvents from "../operations/listEvents";
import { isRealDate, selectEvents, type Entry } from "../lib/events";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").refine(isRealDate, "no such date");
/** Showings in a page: 14 days have about 20, the whole calendar about 90. */
const PAGE_SIZE = 100;
const MAX_PAGES = 5;
/** robots.txt asks for 5 seconds between requests (Crawl-delay: 5). Tests set it to 0. */
export const pause = { ms: 5_000 };

const row = z.object({
  id: z.string().min(1),
  eventId: z.string().min(1),
  title: z.string().min(1),
  type: z.string().min(1).nullable(),
  date: z.string().min(1),
  time: z.string().nullable(),
  endTime: z.string().nullable(),
  venue: z.string().min(1),
  address: z.string().min(1),
  area: z.string().min(1),
  priceDKK: z.number().nullable(),
  free: z.boolean().nullable(),
  priceText: z.string().min(1).nullable(),
  ageFrom: z.number().nullable(),
  soldOut: z.literal(true).nullable(),
  cancelled: z.boolean(),
  url: z.string().min(1),
  ticketUrl: z.string().min(1).nullable(),
  description: z.string().min(1).nullable(),
});

export default defineCommand({
  name: "event list",
  summary:
    "What is on at Moesgaard Museum (Moesgård Allé 15, Højbjerg, south of Aarhus) on a day or period, soonest first: guided tours of the exhibitions, evening talks, concerts, workshops and Saturday brunches with a talk, each showing with start, end, price, text and ticket link; not the exhibitions themselves",
  args: z.object({
    from: isoDate.optional().describe("first date an event is on, YYYY-MM-DD (default: today)"),
    to: isoDate.optional().describe("last date an event is on, YYYY-MM-DD (default: the same as --from)"),
    includeCancelled: z.boolean().default(false).describe("also events that say they are cancelled or postponed"),
    limit: z.coerce.number().int().min(1).max(300).default(40).describe("most events to return (default 40)"),
  }),
  uses: [listEvents],
  output: z.object({ source: z.string().min(1), events: z.array(row), total: z.number(), complete: z.boolean(), unreadable: z.number() }),
  run: async (args, { call }) => {
    const now = new Date().toLocaleString("sv-SE", { timeZone: "Europe/Copenhagen" });
    const from = args.from ?? now.slice(0, 10);
    const to = args.to ?? from;
    if (to < from) inputFailure("--to is before --from.");
    const entries: Entry[] = [];
    let truncated = true;
    for (let page = 0; page < MAX_PAGES && truncated; page++) {
      if (page) await Bun.sleep(pause.ms);
      const r = await call(listEvents, { limit: String(PAGE_SIZE), offset: String(entries.length) });
      const got = r.events.flatMap((d) => d.events);
      entries.push(...got);
      // soonest first: past the period there is nothing more of it
      truncated = r.hasMore && !(r.events.at(-1)?.date! > to);
      if (!got.length) break;
    }
    return selectEvents(entries, { now, from, to, includeCancelled: args.includeCancelled, limit: args.limit, truncated });
  },
});
